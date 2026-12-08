package com.analytics.repository;

import com.analytics.model.Metric;
import org.springframework.data.mongodb.repository.ReactiveMongoRepository;
import reactor.core.publisher.Flux;

public interface MetricMongoRepository extends ReactiveMongoRepository<Metric, String> {
    Flux<Metric> findTop50ByOrderByTimestampDesc();
    Flux<Metric> findBySourceOrderByTimestampDesc(String source);
}
