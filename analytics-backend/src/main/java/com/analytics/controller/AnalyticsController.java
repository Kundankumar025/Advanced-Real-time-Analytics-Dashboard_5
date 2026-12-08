package com.analytics.controller;

import com.analytics.model.Metric;
import com.analytics.model.PredictionRequest;
import com.analytics.model.PredictionResult;
import com.analytics.model.SearchResults;
import com.analytics.service.AnalyticsService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.codec.ServerSentEvent;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Duration;

@RestController
@RequestMapping("/api/analytics")
@CrossOrigin(origins = "*")
public class AnalyticsController {

    private final AnalyticsService analyticsService;

    public AnalyticsController(AnalyticsService analyticsService) {
        this.analyticsService = analyticsService;
    }

    @GetMapping("/metrics")
    public Flux<Metric> getRecentMetrics() {
        return analyticsService.getRecentMetrics();
    }

    @PostMapping("/metrics")
    @ResponseStatus(HttpStatus.CREATED)
    public Mono<Metric> ingestMetric(@RequestBody Metric metric) {
        return analyticsService.ingestMetric(metric);
    }

    @GetMapping(value = "/metrics/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public Flux<ServerSentEvent<Metric>> streamMetrics() {
        return analyticsService.getRealTimeMetrics()
                .map(metric -> ServerSentEvent.<Metric>builder()
                        .id(metric.getId())
                        .event("metric-update")
                        .data(metric)
                        .build())
                .delayElements(Duration.ofSeconds(1));
    }

    @GetMapping("/search")
    public Mono<SearchResults> searchMetrics(
            @RequestParam String query,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return analyticsService.searchMetrics(query, page, size);
    }

    @PostMapping("/predict")
    public Mono<PredictionResult> predictTrend(@Valid @RequestBody PredictionRequest request) {
        return analyticsService.predictTrend(request);
    }
}
