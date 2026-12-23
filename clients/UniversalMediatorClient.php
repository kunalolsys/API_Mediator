<?php
class UniversalMediatorClient {
  public function __construct(
    private string $baseUrl = 'http://localhost:4000',
    private string $apiKey = '',
    private int $timeoutSec = 8
  ) {}

  private function post(string $path, array $payload): array {
    $ch = curl_init(rtrim($this->baseUrl, '/') . $path);
    $headers = ['Content-Type: application/json'];
    if ($this->apiKey !== '') $headers[] = 'x-api-key: ' . $this->apiKey;
    curl_setopt_array($ch, [
      CURLOPT_POST => true,
      CURLOPT_HTTPHEADER => $headers,
      CURLOPT_POSTFIELDS => json_encode($payload),
      CURLOPT_RETURNTRANSFER => true,
      CURLOPT_TIMEOUT => $this->timeoutSec,
    ]);
    $raw = curl_exec($ch);
    curl_close($ch);
    return json_decode($raw ?: '{}', true) ?: [];
  }

  public function convert(array $payload): array {
    return $this->post('/mediate', $payload);
  }

  public function execute(array $payload): array {
    return $this->post('/execute', $payload);
  }
}
