package com.analytics.service;

import com.analytics.model.Metric;
import com.analytics.model.PredictionRequest;
import com.analytics.model.PredictionResult;
import com.analytics.repository.AuditEventRepository;
import com.analytics.repository.MetricMongoRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.github.resilience4j.circuitbreaker.CircuitBreakerRegistry;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.elasticsearch.core.ElasticsearchOperations;
import org.springframework.data.mongodb.core.ReactiveMongoTemplate;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.ReactiveValueOperations;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Mono;
import reactor.test.StepVerifier;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AnalyticsServiceTest {

    @Mock private ReactiveMongoTemplate mongoTemplate;
    @Mock private MetricMongoRepository metricRepository;
    @Mock private AuditEventRepository auditEventRepository;
    @Mock private ReactiveStringRedisTemplate redisTemplate;
    @Mock private ReactiveValueOperations<String, String> valueOps;
    @Mock private ElasticsearchOperations elasticsearchOperations;

    private WebSocketService webSocketService;
    private AnalyticsService analyticsService;

    @BeforeEach
    void setUp() {
        webSocketService = new WebSocketService(new ObjectMapper());
        analyticsService = new AnalyticsService(
                mongoTemplate,
                metricRepository,
                auditEventRepository,
                redisTemplate,
                elasticsearchOperations,
                webSocketService,
                WebClient.builder(),
                CircuitBreakerRegistry.ofDefaults(),
                "http://localhost:5999",
                "http://localhost:5998/predict"
        );
    }

    @Test
    void ingestMetricSavesAndPublishesToWebSocketStream() {
        Metric metric = new Metric(
                null, "api.latency", "P95 API latency", "app-metrics",
                115.4, "ms", "us-east", List.of("api", "latency"),
                Instant.now(), Map.of("host", "pod-1")
        );

        when(metricRepository.save(any(Metric.class))).thenAnswer(inv -> Mono.just(inv.getArgument(0)));
        when(redisTemplate.opsForValue()).thenReturn(valueOps);
        when(valueOps.set(anyString(), anyString(), any(Duration.class))).thenReturn(Mono.just(true));

        StepVerifier.create(webSocketService.getLiveStream().take(1))
                .then(() -> analyticsService.ingestMetric(metric).block())
                .assertNext(emitted -> {
                    assertThat(emitted.getId()).isNotBlank();
                    assertThat(emitted.getName()).isEqualTo("api.latency");
                    assertThat(emitted.getValue()).isEqualTo(115.4);
                })
                .verifyComplete();
    }

    @Test
    void fallbackLinearForecastProjectsUpwardTrend() {
        PredictionRequest req = new PredictionRequest("revenue", List.of(100.0, 110.0, 120.0, 130.0), 3);
        PredictionResult result = analyticsService.fallbackLinearForecast(req);

        assertThat(result.trend()).isEqualTo("UP");
        assertThat(result.predictions()).containsExactly(140.0, 150.0, 160.0);
        assertThat(result.upperBound()).hasSize(3);
        assertThat(result.lowerBound()).hasSize(3);
    }
}
