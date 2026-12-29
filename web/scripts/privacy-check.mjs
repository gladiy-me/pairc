import pg from "pg";

// Use only the runtime connection. Emit boolean checks, never credentials, hostnames or member data.
async function check() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) throw Error();
  const db = new pg.Client({ connectionString: url, connectionTimeoutMillis: 5000 });
  await db.connect();
  try {
    await db.query("begin read only");
    await db.query("set local statement_timeout='5s'");
    const {
      rows: [flags],
    } = await db.query(`select
    not (rolsuper or rolcreaterole or rolcreatedb or rolreplication or rolbypassrls) as limited_role,
    not has_schema_privilege(current_user,'public','CREATE') as no_public_ddl,
    not exists(select 1 from pg_class where oid in ('profiles'::regclass,'wallet_sessions'::regclass,'proposals'::regclass) and pg_has_role(current_user,relowner,'MEMBER')) as separate_owner,
    not has_table_privilege(current_user,'app_secrets','SELECT') as legacy_secrets_isolated,
    not has_table_privilege(current_user,'profiles','TRUNCATE') as no_truncate,
    not exists(select 1 from profiles where not demo and contact<>'') as no_legacy_contacts,
    exists(select 1 from pg_stat_ssl where pid=pg_backend_pid() and ssl) as encrypted_db_connection
    from pg_roles where rolname=current_user`);
    if (!flags) throw Error();
    await db.query("rollback");
    const key = process.env.PAIRC_CONTACT_KEY?.trim() || "";
    const checks = {
      ...flags,
      contact_key_format:
        Buffer.from(key, "base64").length === 32 && Buffer.from(key, "base64").toString("base64") === key,
      https_origin: /^https:\/\/[^/]+\/?$/.test(process.env.PAIRC_ORIGIN || ""),
      cleanup_configured: !!process.env.CRON_SECRET?.trim(),
      no_privileged_runtime_url: !process.env.DATABASE_URL_UNPOOLED,
    };
    console.log(JSON.stringify(checks));
    if (!Object.values(checks).every(Boolean)) process.exitCode = 2;
  } finally {
    await db.end();
  }
}
check().catch(() => {
  console.error("Privacy check unavailable. Verify the runtime connection and schema.");
  process.exitCode = 1;
});
