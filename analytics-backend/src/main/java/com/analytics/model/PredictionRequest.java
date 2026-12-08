package com.analytics.model;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record PredictionRequest(
        @NotBlank String metricName,
        @NotEmpty List<Double> history,
        @Min(1) @Max(60) int horizon
) {}
