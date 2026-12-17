<?php

declare(strict_types=1);

namespace Embergsoft\Redaktionshelfer\Mail;

use Embergsoft\Redaktionshelfer\Service\Settings;

/** Mails of allowed senders. */
final readonly class Mailbox
{
    private const LOOK_AT = 150;   // newest mails of the folder
    private const SHOW = 30;
    private const MAX_BYTES = 26214400;

    public function __construct(private Settings $settings) {}

    /** @return list<array{uid: int, from: string, subject: string, date: string}> newest first */
    public function latest(): array
    {
        return $this->run(function (ImapClient $client, int $count): array {
            $mails = [];
            foreach ($count > 0 ? $client->headers(max(1, $count - self::LOOK_AT + 1), $count) : [] as $uid => $mail) {
                $message = MimeMessage::parse($mail['header'] . "\r\n\r\n");
                if ($this->isAllowed($message->from) && $mail['size'] <= self::MAX_BYTES) {
                    $time = strtotime($message->date);
                    $mails[] = ['uid' => $uid, 'from' => $message->from, 'subject' => $message->subject, 'date' => $time ? date('c', $time) : ''];
                }
            }
            return array_slice(array_reverse($mails), 0, self::SHOW);
        });
    }

    public function read(int $uid): ?MimeMessage
    {
        return $this->run(function (ImapClient $client) use ($uid): ?MimeMessage {
            $raw = $client->message($uid);
            $message = $raw === null ? null : MimeMessage::parse($raw);
            return $message !== null && $this->isAllowed($message->from) ? $message : null;
        });
    }

    private function isAllowed(string $address): bool
    {
        foreach ($address === '' ? [] : $this->settings->allowedSenders() as $allowed) {
            if ($address === $allowed || (str_starts_with($allowed, '@') && str_ends_with($address, $allowed))) {
                return true;
            }
        }
        return false;
    }

    private function run(\Closure $task): mixed
    {
        $client = new ImapClient();
        try {
            $client->connect($this->settings->get('imapHost'), (int)$this->settings->get('imapPort') ?: 993, $this->settings->get('imapEncryption') ?: 'ssl', $this->settings->get('imapUser'), $this->settings->imapPassword());
            return $task($client, $client->open($this->settings->get('imapFolder') ?: 'INBOX'));
        } finally {
            $client->close();
        }
    }
}
