<?php
declare(strict_types=1);

// Regras comerciais, num lugar só:
// - a prévia grátis é montada no aparelho, só com os números da conversa: não passa pelo servidor nem gasta IA;
// - cada vídeo com IA gasta 1 crédito ao ser gerado, com até 5 trocas de cena, até 2 cenas extras e o download;
// - vídeos gerados de graça antes dessa regra (11/12/2026) ainda podem ser liberados com 1 crédito.
// Trocas e cenas extras: TROCAS_POR_VIDEO e CENAS_EXTRAS no .env.
// Os créditos são do e-mail da compra (tabela contas). Um aparelho sem compra guarda créditos só de teste.
final class Conta
{
    public const PACOTES = [
        1 => ['creditos' => 1, 'valor' => 6.90, 'nome' => '1 vídeo'],
        3 => ['creditos' => 3, 'valor' => 14.90, 'nome' => '3 vídeos'],
        6 => ['creditos' => 6, 'valor' => 24.90, 'nome' => '6 vídeos'],
    ];

    // Um pedido em andamento (ok ainda vazio) conta como usado por 3 minutos: dois pedidos ao mesmo tempo não ganham em dobro.
    public const VALE = "(ok = 1 OR (ok IS NULL AND ts >= datetime('now', '-3 minutes')))";

    private ?int $contaId;

    public function __construct(private PDO $db, private string $dispositivo)
    {
        $q = $db->prepare('SELECT conta_id FROM aparelhos WHERE dispositivo = ?');
        $q->execute([$dispositivo]);
        $id = $q->fetchColumn();
        $this->contaId = $id === false ? null : (int) $id;
    }

    public static function prepararBanco(PDO $db): void
    {
        $db->exec('CREATE TABLE IF NOT EXISTS creditos (
            id INTEGER PRIMARY KEY, ts TEXT, dispositivo TEXT, delta INTEGER, motivo TEXT, video_id INTEGER, asaas_id TEXT)');
        $cols = array_column($db->query('PRAGMA table_info(creditos)')->fetchAll(PDO::FETCH_ASSOC), 'name');
        if (!in_array('conta_id', $cols, true)) $db->exec('ALTER TABLE creditos ADD COLUMN conta_id INTEGER');
        // Só o e-mail fica aqui. Nome e CPF vão direto para o Asaas.
        $db->exec('CREATE TABLE IF NOT EXISTS contas (id INTEGER PRIMARY KEY, ts TEXT, email TEXT UNIQUE, asaas_cliente TEXT)');
        $db->exec('CREATE TABLE IF NOT EXISTS aparelhos (dispositivo TEXT PRIMARY KEY, conta_id INTEGER, ts TEXT)');
        $db->exec('CREATE TABLE IF NOT EXISTS pedidos (
            id INTEGER PRIMARY KEY, ts TEXT, uuid TEXT UNIQUE, conta_id INTEGER, dispositivo TEXT, pacote INTEGER,
            creditos INTEGER, valor REAL, metodo TEXT, asaas_id TEXT, status TEXT, pago_em TEXT, ip_hash TEXT)');
        $cols = array_column($db->query('PRAGMA table_info(pedidos)')->fetchAll(PDO::FETCH_ASSOC), 'name');
        if (!in_array('consultado_em', $cols, true)) $db->exec('ALTER TABLE pedidos ADD COLUMN consultado_em INTEGER');
        // Medição (docs/MEDICAO.md, seção 4): 0 = a compra ainda não virou um "purchase" no navegador de quem comprou.
        // O que já estava pago antes de a coluna existir fica como medido, para não sair com data errada.
        if (!in_array('medido', $cols, true)) {
            $db->exec('ALTER TABLE pedidos ADD COLUMN medido INTEGER DEFAULT 0');
            $db->exec("UPDATE pedidos SET medido = 1 WHERE status = 'pago'");
        }
        // Convites de clientes de teste: link de uso único que dá créditos sem pagar (criados no painel).
        // Guarda só o hash do código e um apelido; o WhatsApp de quem recebe não fica no servidor.
        $db->exec('CREATE TABLE IF NOT EXISTS convites (
            id INTEGER PRIMARY KEY, ts TEXT, token_hash TEXT UNIQUE, nome TEXT, creditos INTEGER,
            expira TEXT, usado_em TEXT, dispositivo TEXT, cancelado INTEGER DEFAULT 0)');
        $db->exec('CREATE TABLE IF NOT EXISTS entradas (token_hash TEXT PRIMARY KEY, conta_id INTEGER, expira TEXT, usado INTEGER DEFAULT 0, ip_hash TEXT, ts TEXT)');
    }

    public function contaId(): ?int { return $this->contaId; }

    public function email(): ?string
    {
        if (!$this->contaId) return null;
        $q = $this->db->prepare('SELECT email FROM contas WHERE id = ?');
        $q->execute([$this->contaId]);
        return $q->fetchColumn() ?: null;
    }

    /** Liga este aparelho a uma conta e leva junto o que ele tinha de crédito solto. */
    public function vincular(int $contaId): void
    {
        $this->db->prepare("INSERT INTO aparelhos (dispositivo, conta_id, ts) VALUES (?, ?, datetime('now'))
            ON CONFLICT(dispositivo) DO UPDATE SET conta_id = excluded.conta_id, ts = excluded.ts")->execute([$this->dispositivo, $contaId]);
        $this->db->prepare('UPDATE creditos SET conta_id = ? WHERE dispositivo = ? AND conta_id IS NULL')->execute([$contaId, $this->dispositivo]);
        $this->contaId = $contaId;
    }

    public static function contaPorEmail(PDO $db, string $email, bool $criar): ?int
    {
        $q = $db->prepare('SELECT id FROM contas WHERE email = ?');
        $q->execute([$email]);
        $id = $q->fetchColumn();
        if ($id !== false) return (int) $id;
        if (!$criar) return null;
        $db->prepare("INSERT INTO contas (ts, email) VALUES (datetime('now'), ?)")->execute([$email]);
        return (int) $db->lastInsertId();
    }

    public function saldo(): int
    {
        $q = $this->contaId
            ? $this->db->prepare('SELECT COALESCE(SUM(delta), 0) FROM creditos WHERE conta_id = ?')
            : $this->db->prepare('SELECT COALESCE(SUM(delta), 0) FROM creditos WHERE dispositivo = ? AND conta_id IS NULL');
        $q->execute([$this->contaId ?? $this->dispositivo]);
        return (int) $q->fetchColumn();
    }

    public function videoPago(int $videoId): bool
    {
        $q = $this->db->prepare('SELECT COUNT(*) FROM creditos WHERE video_id = ? AND delta < 0');
        $q->execute([$videoId]);
        return (int) $q->fetchColumn() > 0;
    }

    public function videoEhMeu(int $videoId): bool
    {
        $q = $this->db->prepare("SELECT dispositivo FROM geracoes WHERE id = ? AND modo = 'video' AND ok = 1");
        $q->execute([$videoId]);
        return $q->fetchColumn() === $this->dispositivo;
    }

    public function trocasUsadas(int $videoId): int
    {
        $q = $this->db->prepare("SELECT COUNT(*) FROM geracoes WHERE modo = 'cena' AND " . self::VALE . " AND video_id = ?");
        $q->execute([$videoId]);
        return (int) $q->fetchColumn();
    }

    public function limiteTrocas(int $videoId): int
    {
        return $this->videoPago($videoId) ? self::trocasPorVideo() : 0;
    }

    public function extrasUsadas(int $videoId): int
    {
        $q = $this->db->prepare("SELECT COUNT(*) FROM geracoes WHERE modo = 'extra' AND " . self::VALE . " AND video_id = ?");
        $q->execute([$videoId]);
        return (int) $q->fetchColumn();
    }

    public function limiteExtras(int $videoId): int
    {
        return $this->videoPago($videoId) ? self::cenasExtras() : 0;
    }

    public static function trocasPorVideo(): int { return (int) cfg('TROCAS_POR_VIDEO', '5'); }
    public static function cenasExtras(): int { return (int) cfg('CENAS_EXTRAS', '2'); }

    /** Gasta 1 crédito num vídeo. Devolve false se não houver saldo. Idempotente por vídeo. */
    public function gastarNoVideo(int $videoId): bool
    {
        // IMMEDIATE: pega a vez de escrever antes de ler o saldo, para dois gastos ao mesmo tempo não passarem juntos.
        $fora = !$this->db->inTransaction() && !self::$naVez;
        if ($fora) self::vez($this->db);
        try {
            if ($this->videoPago($videoId)) { if ($fora) self::soltar($this->db, true); return true; }
            if ($this->saldo() < 1) { if ($fora) self::soltar($this->db, false); return false; }
            $this->db->prepare("INSERT INTO creditos (ts, dispositivo, conta_id, delta, motivo, video_id) VALUES (datetime('now'), ?, ?, -1, 'video', ?)")
                ->execute([$this->dispositivo, $this->contaId, $videoId]);
            if ($fora) self::soltar($this->db, true);
            return true;
        } catch (Throwable $e) {
            if ($fora) self::soltar($this->db, false);
            throw $e;
        }
    }

    /**
     * Devolve créditos presos: vídeos deste aparelho cuja geração falhou ou morreu no meio
     * (linha sem resultado há mais de 10 minutos; o pedido mais longo dura uns 3).
     */
    public function devolverPresos(): void
    {
        $this->db->prepare("DELETE FROM creditos WHERE delta < 0 AND motivo = 'video' AND dispositivo = ? AND video_id IN (
            SELECT id FROM geracoes WHERE modo = 'video' AND dispositivo = ? AND (ok = 0 OR (ok IS NULL AND ts < datetime('now', '-10 minutes'))))")
            ->execute([$this->dispositivo, $this->dispositivo]);
    }

    /** Passa o crédito de um vídeo para outro (vídeo refeito porque o primeiro não chegou ao aparelho). */
    public function moverCredito(int $de, int $para): void
    {
        $this->db->prepare("UPDATE creditos SET video_id = ? WHERE video_id = ? AND delta < 0 AND motivo = 'video'")->execute([$para, $de]);
    }

    /** Devolve o crédito de um vídeo que não chegou a ser gerado. */
    public function devolverDoVideo(int $videoId): void
    {
        $this->db->prepare("DELETE FROM creditos WHERE video_id = ? AND delta < 0 AND motivo = 'video'")->execute([$videoId]);
    }

    private static bool $naVez = false;

    /** Abre uma transação que já segura a escrita (BEGIN IMMEDIATE). */
    public static function vez(PDO $db): void
    {
        $db->exec('BEGIN IMMEDIATE');
        self::$naVez = true;
    }

    public static function soltar(PDO $db, bool $gravar): void
    {
        if (!self::$naVez) return;
        self::$naVez = false;
        $db->exec($gravar ? 'COMMIT' : 'ROLLBACK');
    }

    public function adicionar(int $qtd, string $motivo, ?string $asaasId = null): void
    {
        $this->db->prepare("INSERT INTO creditos (ts, dispositivo, conta_id, delta, motivo, asaas_id) VALUES (datetime('now'), ?, ?, ?, ?, ?)")
            ->execute([$this->dispositivo, $this->contaId, $qtd, $motivo, $asaasId]);
    }

    /**
     * Resgata um convite neste aparelho. Uso único e um convite por aparelho.
     * Devolve os créditos ganhos ou a mensagem do problema.
     */
    public function resgatarConvite(string $token): int|string
    {
        if (!preg_match('/^[a-f0-9]{32,64}$/', $token)) return 'Esse convite não é válido.';
        $hash = hash('sha256', $token);
        $q = $this->db->prepare("SELECT COUNT(*) FROM creditos WHERE dispositivo = ? AND motivo = 'convite'");
        $q->execute([$this->dispositivo]);
        $jaTem = (int) $q->fetchColumn() > 0;
        $u = $this->db->prepare("UPDATE convites SET usado_em = datetime('now'), dispositivo = ?
            WHERE token_hash = ? AND usado_em IS NULL AND cancelado = 0 AND expira >= datetime('now')");
        $this->db->beginTransaction();
        if ($jaTem) { $this->db->rollBack(); return 'Este celular já usou um convite. Os vídeos de presente continuam no seu saldo.'; }
        $u->execute([$this->dispositivo, $hash]);
        if ($u->rowCount() !== 1) {
            $this->db->rollBack();
            $q = $this->db->prepare('SELECT dispositivo FROM convites WHERE token_hash = ?');
            $q->execute([$hash]);
            $dono = $q->fetchColumn();
            return $dono === $this->dispositivo ? 'Você já usou este convite.' : 'Esse convite expirou ou já foi usado.';
        }
        $q = $this->db->prepare('SELECT creditos FROM convites WHERE token_hash = ?');
        $q->execute([$hash]);
        $n = (int) $q->fetchColumn();
        $this->adicionar($n, 'convite');
        $this->db->commit();
        return $n;
    }

    /**
     * Marca o pedido como pago e credita a conta. Seguro contra repetição (webhook + consulta + cartão).
     * Devolve true só na primeira vez.
     */
    public static function confirmarPedido(PDO $db, int $pedidoId): bool
    {
        $db->beginTransaction();
        try {
            $u = $db->prepare("UPDATE pedidos SET status = 'pago', pago_em = datetime('now') WHERE id = ? AND status != 'pago'");
            $u->execute([$pedidoId]);
            if ($u->rowCount() !== 1) { $db->rollBack(); return false; }
            $p = $db->prepare('SELECT * FROM pedidos WHERE id = ?');
            $p->execute([$pedidoId]);
            $p = $p->fetch(PDO::FETCH_ASSOC);
            $db->prepare("INSERT INTO creditos (ts, dispositivo, conta_id, delta, motivo, asaas_id) VALUES (datetime('now'), ?, ?, ?, 'compra', ?)")
                ->execute([$p['dispositivo'], $p['conta_id'], $p['creditos'], $p['asaas_id']]);
            // Só agora o aparelho que comprou passa a usar a conta do e-mail. Antes do pagamento, digitar o e-mail
            // de outra pessoa no checkout não dá acesso a nada.
            (new self($db, (string) $p['dispositivo']))->vincular((int) $p['conta_id']);
            $db->commit();
            return true;
        } catch (Throwable $e) {
            $db->rollBack();
            throw $e;
        }
    }

    public function estado(?int $videoId = null): array
    {
        $this->devolverPresos();
        $e = ['saldo' => $this->saldo(), 'email' => self::mascarar($this->email()), 'a_medir' => $this->aMedir()];
        if ($videoId && $this->videoEhMeu($videoId)) {
            $e['video'] = [
                'pago' => $this->videoPago($videoId),
                'trocas_usadas' => $this->trocasUsadas($videoId),
                'trocas_limite' => $this->limiteTrocas($videoId),
                'extras_usadas' => $this->extrasUsadas($videoId),
                'extras_limite' => $this->limiteExtras($videoId),
            ];
        }
        return $e;
    }

    /** Compras pagas deste aparelho que ainda não foram medidas. Só o aparelho que comprou recebe. */
    public function aMedir(): array
    {
        $q = $this->db->prepare("SELECT uuid AS pedido, pacote, valor, metodo FROM pedidos
            WHERE dispositivo = ? AND status = 'pago' AND medido = 0 AND pago_em >= datetime('now', '-30 days') ORDER BY id LIMIT 5");
        $q->execute([$this->dispositivo]);
        return array_map(fn ($p) => ['pedido' => $p['pedido'], 'pacote' => (int) $p['pacote'], 'valor' => (float) $p['valor'], 'metodo' => $p['metodo']], $q->fetchAll(PDO::FETCH_ASSOC));
    }

    /** O navegador avisou que mediu estas compras. Só marca pedido pago e deste aparelho. */
    public function marcarMedidos(array $uuids): void
    {
        $u = $this->db->prepare("UPDATE pedidos SET medido = 1 WHERE uuid = ? AND dispositivo = ? AND status = 'pago'");
        foreach (array_slice($uuids, 0, 5) as $uuid) {
            if (is_string($uuid) && preg_match('/^[a-f0-9]{24}$/', $uuid)) $u->execute([$uuid, $this->dispositivo]);
        }
    }

    /** "marina@gmail.com" vira "ma•••@gmail.com": mostra de quem é a conta sem expor o e-mail inteiro. */
    public static function mascarar(?string $email): ?string
    {
        if (!$email || !str_contains($email, '@')) return null;
        [$u, $d] = explode('@', $email, 2);
        return mb_substr($u, 0, 2) . '•••@' . $d;
    }

    public static function emailValido(string $email): bool
    {
        return (bool) filter_var($email, FILTER_VALIDATE_EMAIL) && strlen($email) <= 120;
    }

    public static function cpfValido(string $cpf): bool
    {
        $c = preg_replace('/\D/', '', $cpf);
        if (strlen($c) !== 11 || preg_match('/^(\d)\1{10}$/', $c)) return false;
        for ($t = 9; $t < 11; $t++) {
            $s = 0;
            for ($i = 0; $i < $t; $i++) $s += (int) $c[$i] * ($t + 1 - $i);
            if ((int) $c[$t] !== ((10 * $s) % 11) % 10) return false;
        }
        return true;
    }
}
