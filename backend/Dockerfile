FROM eclipse-temurin:25-jdk AS build
WORKDIR /build
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sh ./mvnw -q -B dependency:go-offline
COPY src/main src/main
RUN sh ./mvnw -q -B package -Dmaven.test.skip=true && mv target/*.jar app.jar

FROM eclipse-temurin:25-jre
RUN useradd --system --uid 10001 app && mkdir /photos && chown app /photos
COPY --from=build /build/app.jar /app.jar
USER app
ENV SPRING_PROFILES_ACTIVE=prod PHOTO_DIR=/photos
CMD ["java", "-XX:MaxRAMPercentage=60", "-jar", "/app.jar"]
