export type HealthResponse = {
  status: "ok";
  service: "orchidea-api";
  environment: "development" | "test" | "production";
  timestamp: string;
};

export type ErrorResponse = {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
};

