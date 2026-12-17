<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Mail;

/**
 * Small read only IMAP client (PHP has no imap extension since 8.4). The mailbox is opened
 * with EXAMINE and read with BODY.PEEK: nothing is changed, mails stay unread.
 */
final class ImapClient
{
    /** @var resource|null */
    private $stream;
    private int $tag = 0;

    public function connect(string $host, int $port, string $encryption, string $user, string $password): void
    {
        $context = stream_context_create(['ssl' => ['peer_name' => $host, 'SNI_enabled' => true]]);
        $stream = @stream_socket_client(($encryption === 'ssl' ? 'ssl' : 'tcp') . '://' . $host . ':' . $port, $errno, $error, 10, STREAM_CLIENT_CONNECT, $context);
        if ($stream === false) {
            throw new ImapException('Connection failed: ' . ($error ?: 'TLS'), 1766000201);
        }
        stream_set_timeout($stream, 20);
        $this->stream = $stream;
        $this->line();
        if ($encryption === 'starttls') {
            $this->command('STARTTLS');
            if (@stream_socket_enable_crypto($stream, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) !== true) {
                throw new ImapException('STARTTLS failed', 1766000202);
            }
        }
        $this->command('LOGIN ' . $this->quote($user) . ' ' . $this->quote($password));
    }

    /** @return int number of mails */
    public function open(string $folder): int
    {
        foreach ($this->command('EXAMINE ' . $this->quote($folder)) as $response) {
            if (preg_match('/^\* (\d+) EXISTS/i', $response['line'], $m)) {
                return (int)$m[1];
            }
        }
        return 0;
    }

    /** @return array<int, array{size: int, header: string}> newest last, key = UID */
    public function headers(int $from, int $to): array
    {
        $result = [];
        foreach ($this->command(sprintf('FETCH %d:%d (UID RFC822.SIZE BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])', $from, $to)) as $response) {
            if ($response['literals'] !== [] && preg_match('/\bUID (\d+)/i', $response['line'], $uid) && preg_match('/RFC822\.SIZE (\d+)/i', $response['line'], $size)) {
                $result[(int)$uid[1]] = ['size' => (int)$size[1], 'header' => $response['literals'][0]];
            }
        }
        return $result;
    }

    public function message(int $uid): ?string
    {
        foreach ($this->command('UID FETCH ' . $uid . ' (BODY.PEEK[])') as $response) {
            if ($response['literals'] !== []) {
                return $response['literals'][0];
            }
        }
        return null;
    }

    public function close(): void
    {
        if ($this->stream !== null) {
            @fwrite($this->stream, "Z LOGOUT\r\n");
            fclose($this->stream);
            $this->stream = null;
        }
    }

    /** @return list<array{line: string, literals: list<string>}> */
    private function command(string $command): array
    {
        $tag = 'R' . ++$this->tag;
        fwrite($this->stream, $tag . ' ' . $command . "\r\n");
        $responses = [];
        while (true) {
            $line = $this->line();
            $literals = [];
            while (preg_match('/\{(\d+)\}$/', $line, $m)) {
                $literals[] = $this->bytes((int)$m[1]);
                $line = substr($line, 0, -strlen($m[0])) . ' ' . $this->line();
            }
            if (str_starts_with($line, $tag . ' ')) {
                if (!preg_match('/^\S+ OK/i', $line)) {
                    // never the command itself in the message: it may contain the password
                    throw new ImapException('IMAP server: ' . substr($line, strlen($tag) + 1, 200), 1766000203);
                }
                return $responses;
            }
            $responses[] = ['line' => $line, 'literals' => $literals];
        }
    }

    private function line(): string
    {
        $line = fgets($this->stream);
        if ($line === false) {
            throw new ImapException('Connection lost or timeout', 1766000204);
        }
        return rtrim($line, "\r\n");
    }

    private function bytes(int $length): string
    {
        $data = '';
        while (strlen($data) < $length) {
            $part = fread($this->stream, min(65536, $length - strlen($data)));
            if ($part === false || $part === '') {
                throw new ImapException('Connection lost or timeout', 1766000205);
            }
            $data .= $part;
        }
        return $data;
    }

    private function quote(string $value): string
    {
        if (preg_match('/[\r\n\0]/', $value)) {
            throw new ImapException('Invalid character in the settings', 1766000206);
        }
        return '"' . addcslashes($value, '"\\') . '"';
    }
}
