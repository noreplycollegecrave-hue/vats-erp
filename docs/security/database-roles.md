# PostgreSQL Database Roles

| Role            | Purpose                       | Privileges                                                                                                                        |
| :-------------- | :---------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- |
| `vats_owner`    | Object owner (`NOLOGIN`)      | Owns all application schemas, tables, sequences, and functions                                                                    |
| `vats_migrator` | Schema migrations (`LOGIN`)   | Member of `vats_owner`; assumes `vats_owner` during migrations; never used at runtime                                             |
| `vats_api`      | Express API runtime (`LOGIN`) | Least-privilege DML on `core`, `identity`, `pgboss`; `SELECT, INSERT` only on `audit.audit_logs`; `NOSUPERUSER`, `NOBYPASSRLS`    |
| `vats_worker`   | `pg-boss` worker (`LOGIN`)    | `jobs.*`, `pgboss.*`, `SELECT, INSERT` on `audit.audit_logs`; no access to `core.*` or `identity.*`; `NOSUPERUSER`, `NOBYPASSRLS` |

## Future Roles (Reserved)

- `vats_readonly_reporting`: Read-only role for BI/analytics replicas.
- `vats_backup`: `pg_dump` / WAL archiving role without application DML.
