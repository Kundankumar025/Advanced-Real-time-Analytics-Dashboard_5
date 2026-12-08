package com.analytics.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.web.reactive.function.client.WebClient;

@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Value("${analytics.security.permit-demo-mode:true}")
    private boolean permitDemoMode;

    @Bean
    public SecurityWebFilterChain springSecurityFilterChain(ServerHttpSecurity http) {
        http.csrf(ServerHttpSecurity.CsrfSpec::disable);

        if (permitDemoMode) {
            http.authorizeExchange(exchanges -> exchanges
                    .pathMatchers("/actuator/**", "/api/analytics/**", "/ws/**").permitAll()
                    .anyExchange().authenticated()
            );
        } else {
            http.authorizeExchange(exchanges -> exchanges
                    .pathMatchers("/actuator/health", "/actuator/prometheus").permitAll()
                    .anyExchange().authenticated()
            ).oauth2ResourceServer(oauth2 -> oauth2.jwt(jwt -> {}));
        }

        return http.build();
    }

    @Bean
    public WebClient.Builder webClientBuilder() {
        return WebClient.builder();
    }
}
