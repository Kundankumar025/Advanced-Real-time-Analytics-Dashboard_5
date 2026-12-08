package com.analytics.model;

import java.util.List;

public record PredictionResult(
        String metricName,
        String trend,
        List<Double> predictions,
        List<Double> lowerBound,
        List<Double> upperBound,
        double confidence
) {}
