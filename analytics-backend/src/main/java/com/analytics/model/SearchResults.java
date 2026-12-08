package com.analytics.model;

import java.util.List;

public record SearchResults(
        List<Metric> items,
        long totalHits,
        int page,
        int size
) {}
