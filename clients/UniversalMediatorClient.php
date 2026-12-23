<?php
class UniversalMediatorClient {
    private string $baseUrl;
    private string $apiKey;

    public function __construct(string $baseUrl = 'http://localhost:4000', string $apiKey = '') {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->apiKey = $apiKey;
    }

    private function post(string $path, array $payload): array {
        $ch = curl_init($this->baseUrl . $path);
        $headers = ['Content-Type: application/json'];
        if ($this->apiKey !== '') {
            $headers[] = 'x-api-key: ' . $this->apiKey;
        }
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => $headers,
            CURLOPT_POSTFIELDS => json_encode($payload),
            CURLOPT_TIMEOUT => 8,
        ]);
        $raw = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        $data = json_decode($raw ?: '{}', true) ?: [];
        if ($code >= 400 || empty($data['ok'])) {
            throw new RuntimeException($data['error'] ?? "Mediator HTTP {$code}");
        }
        return $data;
    }

    public function convert(array $payload): array {
        return $this->post('/mediate', $payload);
    }

    public function execute(array $payload): array {
        return $this->post('/execute', $payload);
    }
}
