/**
 * Real-time streaming client with WebSocket primary transport and automatic
 * Server-Sent Events (SSE) fallback after consecutive WebSocket failures.
 */
export class RealtimeMetricsClient {
  constructor({
    wsUrl = 'ws://localhost:8080/ws/analytics',
    sseUrl = 'http://localhost:8080/api/analytics/metrics/stream',
    maxWsFailures = 3,
    WebSocketImpl = globalThis.WebSocket,
    EventSourceImpl = globalThis.EventSource,
  } = {}) {
    this.wsUrl = wsUrl;
    this.sseUrl = sseUrl;
    this.maxWsFailures = maxWsFailures;
    this.WebSocketImpl = WebSocketImpl;
    this.EventSourceImpl = EventSourceImpl;

    this.transport = 'disconnected';
    this.wsFailures = 0;
    this.connection = null;
    this.listeners = new Set();
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  emit(event) {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  connect() {
    this.disconnect();
    if (this.WebSocketImpl && this.wsFailures < this.maxWsFailures) {
      this._connectWebSocket();
    } else if (this.EventSourceImpl) {
      this._connectSse();
    } else {
      this.transport = 'unavailable';
    }
    return this.transport;
  }

  _connectWebSocket() {
    this.transport = 'websocket';
    const ws = new this.WebSocketImpl(this.wsUrl);
    this.connection = ws;

    ws.onopen = () => {
      this.wsFailures = 0;
      this.emit({ type: 'status', transport: 'websocket', connected: true });
    };

    ws.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        this.emit({ type: 'metric', data });
      } catch {
        // ignore malformed frames
      }
    };

    ws.onerror = () => {
      this.wsFailures += 1;
      if (this.wsFailures >= this.maxWsFailures && this.EventSourceImpl) {
        this._connectSse();
      }
    };
  }

  _connectSse() {
    if (this.connection && typeof this.connection.close === 'function') {
      this.connection.close();
    }
    this.transport = 'sse';
    const es = new this.EventSourceImpl(this.sseUrl);
    this.connection = es;

    es.onopen = () => {
      this.emit({ type: 'status', transport: 'sse', connected: true });
    };

    es.onmessage = (evt) => {
      try {
        const data = JSON.parse(evt.data);
        this.emit({ type: 'metric', data });
      } catch {
        // ignore malformed frames
      }
    };
  }

  disconnect() {
    if (this.connection && typeof this.connection.close === 'function') {
      this.connection.close();
    }
    this.connection = null;
    this.transport = 'disconnected';
  }
}
