package com.analytics.repository;

import com.analytics.model.AuditEvent;
import org.springframework.data.repository.reactive.ReactiveCrudRepository;
import reactor.core.publisher.Flux;

public interface AuditEventRepository extends ReactiveCrudRepository<AuditEvent, Long> {
    Flux<AuditEvent> findTop20ByOrderByCreatedAtDesc();
}
