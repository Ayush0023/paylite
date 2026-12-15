# One image: the Spring Boot API with the built React app inside it.
# Build: docker build -t paylite .
# Easiest full setup (with PostgreSQL): docker compose up --build   then open http://localhost:8080

# 1) Build the React app
FROM node:22-slim AS frontend
WORKDIR /fe
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# 2) Build the Spring Boot jar, with the React build inside it
FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /be
COPY backend/pom.xml ./
RUN mvn -B -q dependency:go-offline
COPY backend/src ./src
COPY --from=frontend /fe/dist ./src/main/resources/static
RUN mvn -B -q package -DskipTests

# 3) Small runtime image
FROM eclipse-temurin:21-jre
WORKDIR /app
# The base image already has a user with UID 1000, so let the system pick the ID.
RUN useradd -m app
COPY --from=backend /be/target/paylite-1.0.0.jar app.jar
USER app
EXPOSE 8080
# Sized for small containers (e.g. Render Free, 512 MB): heap 60% of RAM, serial GC, small thread stacks.
# Flyway migrations run on start; set SPRING_PROFILES_ACTIVE=demo to add sample data to an empty database.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=60", "-XX:+UseSerialGC", "-Xss512k", "-XX:ReservedCodeCacheSize=64m", "-jar", "app.jar"]
