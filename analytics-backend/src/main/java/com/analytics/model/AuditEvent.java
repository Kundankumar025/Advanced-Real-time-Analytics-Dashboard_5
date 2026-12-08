package com.analytics.model;

import org.springframework.data.annotation.Id;
import org.springframework.data.relational.core.mapping.Table;

import java.time.Instant;

@Table("audit_events")
public class AuditEvent {

    @Id
    private Long id;
    private String actor;
    private String action;
    private String resource;
    private Instant createdAt;

    public AuditEvent() {}

    public AuditEvent(String actor, String action, String resource, Instant createdAt) {
        this.actor = actor;
        this.action = action;
        this.resource = resource;
        this.createdAt = createdAt;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getActor() { return actor; }
    public void setActor(String actor) { this.actor = actor; }
    public String getAction() { return action; }
    public void setAction(String action) { this.action = action; }
    public String getResource() { return resource; }
    public void setResource(String resource) { this.resource = resource; }
    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
