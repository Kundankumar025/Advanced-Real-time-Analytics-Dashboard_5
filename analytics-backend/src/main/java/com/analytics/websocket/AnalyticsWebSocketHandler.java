package com.analytics.websocket;

import com.analytics.service.WebSocketService;
import org.springframework.stereotype.Component;
import org.springframework.web.reactive.socket.WebSocketHandler;
import org.springframework.web.reactive.socket.WebSocketMessage;
import org.springframework.web.reactive.socket.WebSocketSession;
import reactor.core.publisher.Mono;

@Component
public class AnalyticsWebSocketHandler implements WebSocketHandler {

    private final WebSocketService webSocketService;

    public AnalyticsWebSocketHandler(WebSocketService webSocketService) {
        this.webSocketService = webSocketService;
    }

    @Override
    public Mono<Void> handle(WebSocketSession session) {
        Mono<Void> outbound = session.send(
                webSocketService.getJsonStream()
                        .map(session::textMessage)
        );

        Mono<Void> inbound = session.receive()
                .map(WebSocketMessage::getPayloadAsText)
                .then();

        return Mono.zip(outbound, inbound).then();
    }
}
