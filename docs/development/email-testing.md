# Email Background Processing & Local Mailpit Testing

```mermaid
flowchart LR
  API["Express API"] -->|"pg-boss: auth.email.send"| PG[("PostgreSQL pgboss")]
  PG --> Worker["@vats/worker"]
  Worker -->|"EMAIL_DRIVER=console"| Log["Structured Log (No External Email)"]
  Worker -->|"EMAIL_DRIVER=smtp"| Mailpit["Mailpit (:1025 SMTP / :8025 Web UI)"]
```

- Local Docker Compose includes `mailpit` on `127.0.0.1:1025` (SMTP) and `127.0.0.1:8025` (Web UI).
- Host development defaults to `EMAIL_DRIVER=console` so no external emails are ever sent during development or automated testing.
