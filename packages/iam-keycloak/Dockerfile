# Production mode, optimized image: build-time options are applied once here (kc.sh build) instead of being
# recomputed on every start as in development mode (start-dev). Started with kc.sh start --optimized (compose.yml).
FROM quay.io/keycloak/keycloak:26.8.1

# PostgreSQL (address and credentials given at start) and local cache: a single node.
ENV KC_DB=postgres \
    KC_CACHE=local \
    KC_HEALTH_ENABLED=true

RUN /opt/keycloak/bin/kc.sh build
