package com.analytics.service;

import com.analytics.model.Metric;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Sinks;

@Service
public class WebSocketService {

    private static final Logger log = LoggerFactory.getLogger(WebSocketService.class);

    private final Sinks.Many<Metric> metricSink =
            Sinks.many().multicast().onBackpressureBuffer(1024, false);
    private final ObjectMapper objectMapper;

    public WebSocketService(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public void publish(Metric metric) {
        Sinks.EmitResult result = metricSink.tryEmitNext(metric);
        if (result.isFailure() && result != Sinks.EmitResult.FAIL_ZERO_SUBSCRIBER) {
            log.warn("Dropped WebSocket metric emission: {}", result);
        }
    }

    public Flux<Metric> getLiveStream() {
        return metricSink.asFlux();
    }

    public Flux<String> getJsonStream() {
        return metricSink.asFlux()
                .map(this::serializeSafe)
                .filter(json -> !json.isEmpty());
    }

    private String serializeSafe(Metric metric) {
        try {
            return objectMapper.writeValueAsString(metric);
        } catch (JsonProcessingException ex) {
            log.error("Failed to serialize metric for WebSocket broadcast", ex);
            return "";
        }
    }
}
