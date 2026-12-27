# Password Policy & Hashing

- **Algorithm:** Argon2id (`argon2` library) with minimum `19456 KiB` memory, `2` iterations, `1` parallelism.
- **Policy:** Minimum 15 characters, maximum 128 characters, spaces and Unicode preserved without silent truncation, common/compromised passphrase deny-list enforced.
- **Resets:** No arbitrary periodic expiration; compromised or reset credentials increment `credential_version` and revoke all active sessions.
