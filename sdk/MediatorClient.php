<?php
// Plug-and-Play Universal SDK for ANY PHP Project
class MediatorClient {
    private $baseUrl;
    private $apiKey;
    private $target;
    private $dbConfig;

    public function __construct(array $env) {
        $this->baseUrl = rtrim($env['MEDIATOR_URL'] ?? 'http://localhost:4000', '/');
        $this->apiKey  = $env['MEDIATOR_API_KEY'] ?? '';
        $this->target  = strtolower($env['DB_TARGET'] ?? 'mysql');
        $this->dbConfig = ($this->target === 'mysql' || $this->target === 'sql')
            ? [
                'host' => $env['DB_HOST'] ?? '127.0.0.1',
                'port' => (int)($env['DB_PORT'] ?? 3306),
                'user' => $env['DB_USER'] ?? 'root',
                'password' => $env['DB_PASSWORD'] ?? '',
                'database' => $env['DB_NAME'] ?? ''
              ]
            : [
                'uri' => $env['MONGO_URI'] ?? 'mongodb://127.0.0.1:27017',
                'dbName' => $env['DB_NAME'] ?? ''
              ];
    }

    public function call(string $path, array $payload = []): array {
        $body = json_encode(array_merge([
            'target' => $this->target,
            'dbConfig' => $this->dbConfig,
        ], $payload));

        $ch = curl_init($this->baseUrl . $path);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'x-api-key: ' . $this->apiKey,
            ],
            CURLOPT_POSTFIELDS => $body,
        ]);
        $raw = curl_exec($ch);
        curl_close($ch);
        $res = json_decode($raw, true);
        if (empty($res['ok'])) {
            throw new Exception($res['error'] ?? 'Mediator request failed');
        }
        return $res;
    }

    public function inspect(): array { return $this->call('/inspect-schema'); }
    public function sync(array $schemas): array { return $this->call('/sync-schema', ['schemas' => $schemas]); }
    public function query(string $resource, string $action = 'list', array $opts = []): array {
        return $this->call('/execute', array_merge(['resource' => $resource, 'action' => $action], $opts));
    }
}
