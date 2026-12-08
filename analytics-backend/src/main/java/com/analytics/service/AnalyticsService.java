package com.analytics.service;

import com.analytics.model.AuditEvent;
import com.analytics.model.Metric;
import com.analytics.model.PredictionRequest;
import com.analytics.model.PredictionResult;
import com.analytics.model.SearchResults;
import com.analytics.repository.AuditEventRepository;
import com.analytics.repository.MetricMongoRepository;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import io.github.resilience4j.reactor.circuitbreaker.operator.CircuitBreakerOperator;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.elasticsearch.client.elc.NativeQuery;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.elasticsearch.core.SearchHit;
import org.springframework.data.elasticsearch.core.query.Query;
import org.springframework.data.mongodb.core.ReactiveMongoTemplate;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;
import reactor.util.retry.Retry;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AnalyticsService {

    private final ReactiveMongoTemplate mongoTemplate;
    private final MetricMongoRepository metricRepository;
    private final AuditEventRepository auditEventRepository;
    private final ReactiveStringRedisTemplate redisTemplate;
    private final ElasticsearchOperations elasticsearchOperations;
    private final WebSocketService webSocketService;
    private final WebClient webClient;
    private final CircuitBreakerRegistry circuitBreakerRegistry;
    private final String mlFunctionUrl;

    public AnalyticsService(
            ReactiveMongoTemplate mongoTemplate,
            MetricMongoRepository metricRepository,
            AuditEventRepository auditEventRepository,
            ReactiveStringRedisTemplate redisTemplate,
            ElasticsearchOperations elasticsearchOperations,
            WebSocketService webSocketService,
            WebClient.Builder webClientBuilder,
            CircuitBreakerRegistry circuitBreakerRegistry,
            @Value("${analytics.external-api-url}") String externalApiUrl,
            @Value("${analytics.ml-function-url}") String mlFunctionUrl
    ) {
        this.mongoTemplate = mongoTemplate;
        this.metricRepository = metricRepository;
        this.auditEventRepository = auditEventRepository;
        this.redisTemplate = redisTemplate;
        this.elasticsearchOperations = elasticsearchOperations;
        this.webSocketService = webSocketService;
        this.webClient = webClientBuilder.baseUrl(externalApiUrl).build();
        this.circuitBreakerRegistry = circuitBreakerRegistry;
        this.mlFunctionUrl = mlFunctionUrl;
    }

    public Flux<Metric> getRecentMetrics() {
        return metricRepository.findTop50ByOrderByTimestampDesc();
    }

    public Mono<Metric> ingestMetric(Metric metric) {
        if (metric.getId() == null || metric.getId().isBlank()) {
            metric.setId(UUID.randomUUID().toString());
        }
        if (metric.getTimestamp() == null) {
            metric.setTimestamp(Instant.now());
        }
        return metricRepository.save(metric)
                .doOnSuccess(saved -> {
                    webSocketService.publish(saved);
                    redisTemplate.opsForValue()
                            .set("metric:latest:" + saved.getName(), Double.toString(saved.getValue()), Duration.ofMinutes(5))
                            .subscribe();
                });
    }

    public Flux<Metric> getRealTimeMetrics() {
        return Flux.merge(
                        getDatabaseMetrics(),
                        getApiMetrics(),
                        webSocketService.getLiveStream()
                )
                .bufferTimeout(25, Duration.ofSeconds(2))
                .flatMap(this::aggregateMetrics)
                .onBackpressureBuffer(512);
    }

    private Flux<Metric> getDatabaseMetrics() {
        return mongoTemplate.findAll(Metric.class)
                .sample(Duration.ofSeconds(2))
                .onErrorResume(ex -> Flux.empty());
    }

    private Flux<Metric> getApiMetrics() {
        var breaker = circuitBreakerRegistry.circuitBreaker("externalMetrics");
        return webClient.get()
                .uri("/external/metrics")
                .retrieve()
                .bodyToFlux(Metric.class)
                .retryWhen(Retry.backoff(3, Duration.ofSeconds(1)))
                .transformDeferred(CircuitBreakerOperator.of(breaker))
                .onErrorResume(ex -> Flux.empty());
    }

    private Flux<Metric> aggregateMetrics(List<Metric> batch) {
        if (batch.isEmpty()) {
            return Flux.empty();
        }
        double avg = batch.stream().mapToDouble(Metric::getValue).average().orElse(0.0);
        Metric summary = new Metric(
                UUID.randomUUID().toString(),
                "aggregated.throughput",
                "Aggregated multi-source metric batch",
                "stream-aggregator",
                Math.round(avg * 100.0) / 100.0,
                "unit",
                "global",
                List.of("aggregated", "realtime"),
                Instant.now(),
                Map.of("batchSize", batch.size())
        );
        return Flux.fromIterable(batch).concatWithValues(summary);
    }

    public Mono<SearchResults> searchMetrics(String queryText, int page, int size) {
        Query query = NativeQuery.builder()
                .withQuery(q -> q.multiMatch(m -> m
                        .query(queryText)
                        .fields("name^3", "description", "tags^2")
                        .fuzziness("AUTO")))
                .withPageable(PageRequest.of(page, size))
                .build();

        return Mono.fromCallable(() -> elasticsearchOperations.search(query, Metric.class))
                .subscribeOn(Schedulers.boundedElastic())
                .map(hits -> new SearchResults(
                        hits.getSearchHits().stream().map(SearchHit::getContent).toList(),
                        hits.getTotalHits(),
                        page,
                        size
                ))
                .flatMap(results -> auditEventRepository
                        .save(new AuditEvent("system", "SEARCH", queryText, Instant.now()))
                        .onErrorResume(ex -> Mono.empty())
                        .thenReturn(results));
    }

    public Mono<PredictionResult> predictTrend(PredictionRequest request) {
        var breaker = circuitBreakerRegistry.circuitBreaker("mlPredictor");
        return webClient.post()
                .uri(mlFunctionUrl)
                .bodyValue(request)
                .retrieve()
                .bodyToMono(PredictionResult.class)
                .retryWhen(Retry.backoff(2, Duration.ofMillis(500)))
                .transformDeferred(CircuitBreakerOperator.of(breaker))
                .onErrorResume(ex -> Mono.just(fallbackLinearForecast(request)));
    }

    PredictionResult fallbackLinearForecast(PredictionRequest request) {
        List<Double> history = request.history();
        double last = history.get(history.size() - 1);
        double first = history.get(0);
        double slope = history.size() > 1 ? (last - first) / (history.size() - 1) : 0.0;

        List<Double> preds = new java.util.ArrayList<>();
        List<Double> lower = new java.util.ArrayList<>();
        List<Double> upper = new java.util.ArrayList<>();
        for (int i = 1; i <= request.horizon(); i++) {
            double p = last + slope * i;
            preds.add(Math.round(p * 100.0) / 100.0);
            lower.add(Math.round((p * 0.95) * 100.0) / 100.0);
            upper.add(Math.round((p * 1.05) * 100.0) / 100.0);
        }
        String trend = slope > 0.05 ? "UP" : (slope < -0.05 ? "DOWN" : "STABLE");
        return new PredictionResult(request.metricName(), trend, preds, lower, upper, 0.72);
    }
}
