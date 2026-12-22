FROM debian:bookworm-slim AS native
RUN apt-get update && apt-get install -y --no-install-recommends cmake make g++
WORKDIR /src
COPY CMakeLists.txt .
COPY include include
COPY src src
RUN cmake -S . -B out -DCMAKE_BUILD_TYPE=Release -DQUANTUMBODY_BUILD_TESTS=OFF && cmake --build out -j2

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS managed
WORKDIR /src
COPY api/ .
RUN dotnet publish -c Release -o /publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0-noble
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=managed /publish .
COPY --from=native /src/out/quantumbody /app/quantumbody
COPY web wwwroot
ENV LAB_ENGINE=/app/quantumbody ASPNETCORE_URLS=http://+:8080
USER $APP_UID
ENTRYPOINT ["dotnet", "Lab.dll"]
