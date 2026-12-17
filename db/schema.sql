-- ============================================================================
-- 弈策 / 金铲铲阵容助手：PostgreSQL 16 基线 Schema
-- 说明：
--   1. 这是 Drizzle 迁移的目标形态，生产环境以迁移文件为准。
--   2. 所有游戏内容按 season_id 隔离；版本变化生成新快照并更新指针。
--   3. JSONB 用于保留上游灵活字段；高频查询字段单独成列并建索引。
--   4. 用户同步采用 LWW(按 client_ts) + 单调 server_rev 作为增量游标。
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE SEQUENCE IF NOT EXISTS sync_rev_seq AS bigint START WITH 1;

-- ---------------------------------------------------------------------------
-- 数据源与抓取
-- ---------------------------------------------------------------------------

CREATE TABLE data_sources (
  id            text PRIMARY KEY,
  name          text NOT NULL,
  kind          text NOT NULL CHECK (kind IN ('official', 'third_party', 'manual', 'news', 'internal')),
  base_url      text,
  enabled       boolean NOT NULL DEFAULT true,
  license_note  text,
  config        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ingest_runs (
  id                bigserial PRIMARY KEY,
  source_id         text NOT NULL REFERENCES data_sources(id),
  started_at        timestamptz NOT NULL DEFAULT now(),
  finished_at       timestamptz,
  status            text NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'success', 'failed', 'blocked')),
  target_key        text,                         -- 例如 s20-mode19 / notices / hex-stats
  upstream_version  text,
  stats             jsonb NOT NULL DEFAULT '{}'::jsonb,
  diff              jsonb NOT NULL DEFAULT '{}'::jsonb,
  error             text,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ingest_runs_source_time_idx ON ingest_runs (source_id, started_at DESC);
CREATE INDEX ingest_runs_status_idx ON ingest_runs (status) WHERE status IN ('failed', 'blocked');

-- ---------------------------------------------------------------------------
-- 赛季与内容字典
-- ---------------------------------------------------------------------------

CREATE TABLE seasons (
  id              text PRIMARY KEY,               -- 内部 slug，例如 s20-mode19
  game_mode       text NOT NULL,                  -- 例如 19
  season_code     text NOT NULL,                  -- 例如 S20
  name            text NOT NULL,
  source_ids      jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_current      boolean NOT NULL DEFAULT false,
  data_version    text,                           -- 官方版本 + 阵容文件时间 + 数据源版本
  starts_at       timestamptz,
  ends_at         timestamptz,
  fetched_at      timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (game_mode, season_code)
);
CREATE UNIQUE INDEX seasons_one_current_idx ON seasons (is_current) WHERE is_current;

CREATE TABLE champions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id         text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  external_id       text NOT NULL,
  source            text NOT NULL DEFAULT 'official',
  name              text NOT NULL,
  cost              smallint NOT NULL CHECK (cost >= 0),
  is_pool           boolean NOT NULL DEFAULT true,
  traits            text[] NOT NULL DEFAULT '{}',
  aliases           text[] NOT NULL DEFAULT '{}',
  unlock_condition  text,
  slots             smallint NOT NULL DEFAULT 1 CHECK (slots >= 1),
  image_url         text,
  splash_url        text,
  skill_name        text,
  skill_desc        text,
  skill_icon_url    text,
  stats             jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_payload    jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_text       text NOT NULL DEFAULT '',
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, external_id)
);
CREATE INDEX champions_season_cost_idx ON champions (season_id, cost);
CREATE INDEX champions_search_trgm_idx ON champions USING gin (search_text gin_trgm_ops);

CREATE TABLE traits (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id       text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  external_id     text NOT NULL,
  name            text NOT NULL,
  kind            text NOT NULL CHECK (kind IN ('race', 'job', 'trait', 'unique')),
  levels          jsonb NOT NULL DEFAULT '[]'::jsonb,
  description     text NOT NULL DEFAULT '',
  icon_url        text,
  source_payload  jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, external_id)
);
CREATE INDEX traits_season_idx ON traits (season_id);

CREATE TABLE items (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id       text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  external_id     text NOT NULL,
  name            text NOT NULL,
  type            text NOT NULL DEFAULT '',
  description     text NOT NULL DEFAULT '',
  components      text[] NOT NULL DEFAULT '{}',
  trait_external_id text,
  icon_url        text,
  aliases         text[] NOT NULL DEFAULT '{}',
  source_payload  jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_text     text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, external_id)
);
CREATE INDEX items_season_type_idx ON items (season_id, type);
CREATE INDEX items_search_trgm_idx ON items USING gin (search_text gin_trgm_ops);

CREATE TABLE augments (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id       text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  external_id     text NOT NULL,
  name            text NOT NULL,
  level           smallint NOT NULL DEFAULT 1 CHECK (level BETWEEN 1 AND 3),
  description     text NOT NULL DEFAULT '',
  icon_url        text,
  source_payload  jsonb NOT NULL DEFAULT '{}'::jsonb,
  search_text     text NOT NULL DEFAULT '',
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, external_id)
);
CREATE INDEX augments_season_level_idx ON augments (season_id, level);
CREATE INDEX augments_search_trgm_idx ON augments USING gin (search_text gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 阵容与统计
-- ---------------------------------------------------------------------------

CREATE TABLE lineups (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  season_id             text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  source                text NOT NULL CHECK (source IN ('official', 'dataj', 'curated')),
  external_id           text NOT NULL,
  slug                  text NOT NULL UNIQUE,
  title                 text NOT NULL,
  short_name            text NOT NULL DEFAULT '',
  subtitle              text NOT NULL DEFAULT '',
  tier                  text CHECK (tier IN ('S', 'A', 'B', 'C', 'D')),
  difficulty_tag        text,
  tag_name              text,
  author_name           text,
  author_avatar_url     text,
  game_version          text,
  share_code            text,
  share_code_source     text,
  guide                 jsonb NOT NULL DEFAULT '{}'::jsonb,
  board                 jsonb NOT NULL DEFAULT '[]'::jsonb,  -- [{championId,row,col,items,star,carry}]
  stages                jsonb NOT NULL DEFAULT '[]'::jsonb,
  carries               text[] NOT NULL DEFAULT '{}',
  three_star            text[] NOT NULL DEFAULT '{}',
  replacements          jsonb NOT NULL DEFAULT '[]'::jsonb,
  hex_recommended       text[] NOT NULL DEFAULT '{}',
  hex_alternatives      text[] NOT NULL DEFAULT '{}',
  equipment_order       text[] NOT NULL DEFAULT '{}',
  carry_items_main      text[] NOT NULL DEFAULT '{}',
  carry_items_backup    text[] NOT NULL DEFAULT '{}',
  search_text           text NOT NULL DEFAULT '',
  is_active             boolean NOT NULL DEFAULT true,
  source_payload        jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_updated_at     timestamptz,
  fetched_at            timestamptz NOT NULL DEFAULT now(),
  created_at            timestamptz NOT NULL DEFAULT now(),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, source, external_id)
);
CREATE INDEX lineups_season_active_idx ON lineups (season_id, is_active);
CREATE INDEX lineups_season_tier_idx ON lineups (season_id, tier);
CREATE INDEX lineups_search_trgm_idx ON lineups USING gin (search_text gin_trgm_ops);

CREATE TABLE lineup_champions (
  lineup_id    uuid NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  champion_id  uuid NOT NULL REFERENCES champions(id) ON DELETE CASCADE,
  role         text NOT NULL DEFAULT 'unit' CHECK (role IN ('carry', 'tank', 'unit')),
  is_final     boolean NOT NULL DEFAULT true,
  PRIMARY KEY (lineup_id, champion_id, is_final)
);
CREATE INDEX lineup_champions_champion_idx ON lineup_champions (champion_id);

CREATE TABLE lineup_stats (
  id                      bigserial PRIMARY KEY,
  lineup_id               uuid NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  source                  text NOT NULL DEFAULT 'dataj',
  game_version            text NOT NULL,
  sample_count            integer NOT NULL DEFAULT 0 CHECK (sample_count >= 0),
  top4_rate               numeric(5,2) CHECK (top4_rate BETWEEN 0 AND 100),
  top1_rate               numeric(5,2) CHECK (top1_rate BETWEEN 0 AND 100),
  avg_placement           numeric(4,2) CHECK (avg_placement BETWEEN 0 AND 9),
  pick_rate               numeric(5,2) CHECK (pick_rate BETWEEN 0 AND 100),
  placement_distribution  jsonb,
  extra_rates             jsonb NOT NULL DEFAULT '{}'::jsonb,
  tier                    text CHECK (tier IN ('S', 'A', 'B', 'C', 'D')),
  updated_at              timestamptz NOT NULL DEFAULT now(),
  UNIQUE (lineup_id, source, game_version)
);
CREATE INDEX lineup_stats_lineup_idx ON lineup_stats (lineup_id, updated_at DESC);

CREATE TABLE external_comp_map (
  season_id         text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  source            text NOT NULL,
  external_comp_id  text NOT NULL,
  lineup_id         uuid NOT NULL REFERENCES lineups(id) ON DELETE CASCADE,
  match_score       numeric(4,3) NOT NULL DEFAULT 0 CHECK (match_score BETWEEN 0 AND 1),
  method            text NOT NULL DEFAULT 'auto',
  verified          boolean NOT NULL DEFAULT false,
  created_at        timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (season_id, source, external_comp_id)
);
CREATE INDEX external_comp_map_lineup_idx ON external_comp_map (lineup_id);

CREATE TABLE extra_datasets (
  id            bigserial PRIMARY KEY,
  season_id     text NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  kind          text NOT NULL,                    -- unlock / shop / pool / exp / ensemble
  built_at      timestamptz NOT NULL,
  source        text,
  source_url    text,
  license_note  text,
  payload       jsonb NOT NULL,
  is_active     boolean NOT NULL DEFAULT false,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (season_id, kind, built_at)
);
CREATE UNIQUE INDEX extra_datasets_one_active_idx ON extra_datasets (season_id, kind) WHERE is_active;

-- ---------------------------------------------------------------------------
-- 官方公告
-- ---------------------------------------------------------------------------

CREATE TABLE notices (
  id              text PRIMARY KEY,               -- 官方公告 ID
  source          text NOT NULL DEFAULT 'jcc_qq',
  title           text NOT NULL,
  category        text NOT NULL DEFAULT 'other' CHECK (category IN ('ver', 'fix', 'maint', 'other')),
  summary         text NOT NULL DEFAULT '',
  source_url      text NOT NULL,
  raw_html        text,
  sanitized_html  text,
  published_at    timestamptz,
  fetched_at      timestamptz NOT NULL DEFAULT now(),
  is_active       boolean NOT NULL DEFAULT true,
  search_text     text NOT NULL DEFAULT ''
);
CREATE INDEX notices_published_idx ON notices (published_at DESC);
CREATE INDEX notices_category_idx ON notices (category, published_at DESC);
CREATE INDEX notices_search_trgm_idx ON notices USING gin (search_text gin_trgm_ops);

-- ---------------------------------------------------------------------------
-- 账号与会话（先于投票表，便于投票关联用户）
-- ---------------------------------------------------------------------------

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             citext,                     -- 注销且宽限期结束后置空；活跃账号必须填写
  email_verified_at timestamptz,
  password_hash     text,
  nickname          text CHECK (nickname IS NULL OR char_length(nickname) BETWEEN 2 AND 12),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  deleted_at        timestamptz,
  preferences       jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  CHECK (status <> 'active' OR email IS NOT NULL)
);
-- 活跃账号邮箱唯一；已注销记录保留在库中，不占用邮箱，便于同邮箱重新注册。
CREATE UNIQUE INDEX users_active_email_idx ON users (email) WHERE status = 'active';

CREATE TABLE admin_users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          citext NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  role           text NOT NULL DEFAULT 'editor' CHECK (role IN ('admin', 'editor', 'ops')),
  totp_secret    text,
  is_active      boolean NOT NULL DEFAULT true,
  last_login_at  timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  channel            text NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'pwa', 'app')),
  user_agent         text,
  ip_hash            text,
  expires_at         timestamptz NOT NULL,
  revoked_at         timestamptz,
  rotated_from       uuid REFERENCES sessions(id),
  last_seen_at       timestamptz NOT NULL DEFAULT now(),
  created_at         timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_active_idx ON sessions (user_id) WHERE revoked_at IS NULL;

CREATE TABLE admin_sessions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id      uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL UNIQUE,
  ip_hash            text,
  user_agent         text,
  expires_at         timestamptz NOT NULL,
  revoked_at         timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE auth_otps (
  id           bigserial PRIMARY KEY,
  email        citext NOT NULL,
  purpose      text NOT NULL CHECK (purpose IN ('login', 'delete', 'reset_password', 'change_email')),
  code_hash    text NOT NULL,
  expires_at   timestamptz NOT NULL,
  consumed_at  timestamptz,
  attempts     smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  ip_hash      text,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_otps_lookup_idx ON auth_otps (email, purpose, created_at DESC);
CREATE INDEX auth_otps_expiry_idx ON auth_otps (expires_at);

-- ---------------------------------------------------------------------------
-- 热门阵容码、投票、排行快照
-- ---------------------------------------------------------------------------

CREATE TABLE codes (
  id            bigserial PRIMARY KEY,
  name          text NOT NULL,
  season_id     text REFERENCES seasons(id) ON DELETE SET NULL,
  code          text NOT NULL UNIQUE,
  pinyin        text NOT NULL DEFAULT '',
  initials      text NOT NULL DEFAULT '',
  source_note   text,
  is_active     boolean NOT NULL DEFAULT true,
  sort_weight   integer NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX codes_active_idx ON codes (is_active, sort_weight DESC);

CREATE TABLE code_votes (
  code_id     bigint NOT NULL REFERENCES codes(id) ON DELETE CASCADE,
  voter_key   text NOT NULL,                      -- 'u:<user_uuid>' 或 'a:<匿名cookie哈希>'
  user_id     uuid REFERENCES users(id) ON DELETE SET NULL,
  value       smallint NOT NULL CHECK (value BETWEEN 1 AND 5),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (code_id, voter_key)
);
CREATE UNIQUE INDEX code_votes_one_per_user_idx ON code_votes (code_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX code_votes_user_idx ON code_votes (user_id);

CREATE TABLE code_rank_snapshots (
  id            bigserial PRIMARY KEY,
  generated_at  timestamptz NOT NULL DEFAULT now(),
  payload       jsonb NOT NULL,
  generated_by  text NOT NULL DEFAULT 'worker'
);
CREATE INDEX code_rank_snapshots_time_idx ON code_rank_snapshots (generated_at DESC);

-- ---------------------------------------------------------------------------
-- 用户同步
-- ---------------------------------------------------------------------------

CREATE TABLE user_sync_items (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('fav_lineup', 'plan_lineup', 'unlocked_champion', 'fav_code')),
  item_id     text NOT NULL,
  season_id   text NOT NULL DEFAULT '',           -- fav_code 使用空字符串
  state       boolean NOT NULL,                   -- false = 墓碑（已取消/删除）
  client_ts   bigint NOT NULL,                    -- 客户端毫秒时间戳（已校时）
  server_rev  bigint NOT NULL DEFAULT nextval('sync_rev_seq'), -- 每次更新由应用重新分配 nextval，作为拉取游标
  updated_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, kind, item_id, season_id)
);
CREATE INDEX user_sync_items_pull_idx ON user_sync_items (user_id, server_rev);

CREATE TABLE sync_operations (
  op_id       uuid PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  applied_at  timestamptz NOT NULL DEFAULT now(),
  result      jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX sync_operations_user_idx ON sync_operations (user_id, applied_at DESC);

-- ---------------------------------------------------------------------------
-- 站内消息
-- ---------------------------------------------------------------------------

CREATE TABLE inbox_messages (
  id          bigserial PRIMARY KEY,
  user_id     uuid REFERENCES users(id) ON DELETE CASCADE,
  audience    text NOT NULL DEFAULT 'user' CHECK (audience IN ('user', 'all')),
  title       text NOT NULL,
  body        text NOT NULL,
  link        text,
  link_text   text,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK (audience = 'all' OR user_id IS NOT NULL)
);
CREATE INDEX inbox_messages_user_idx ON inbox_messages (user_id, created_at DESC);
CREATE INDEX inbox_messages_all_idx ON inbox_messages (created_at DESC) WHERE audience = 'all';

CREATE TABLE inbox_reads (
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message_id  bigint NOT NULL REFERENCES inbox_messages(id) ON DELETE CASCADE,
  read_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, message_id)
);

-- ---------------------------------------------------------------------------
-- 反馈、埋点、发布、配置、审计、分享图缓存
-- ---------------------------------------------------------------------------

CREATE TABLE feedback (
  id            bigserial PRIMARY KEY,
  user_id       uuid REFERENCES users(id) ON DELETE SET NULL,
  text          text NOT NULL CHECK (char_length(text) BETWEEN 2 AND 2000),
  contact       text,
  route         text,
  device_info   jsonb NOT NULL DEFAULT '{}'::jsonb,
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'triaged', 'replied', 'closed')),
  admin_note    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX feedback_status_idx ON feedback (status, created_at DESC);

CREATE TABLE analytics_events (
  id            bigserial PRIMARY KEY,
  anonymous_id  uuid NOT NULL,
  session_id    uuid,
  event         text NOT NULL,
  route         text,
  channel       text NOT NULL DEFAULT 'web' CHECK (channel IN ('web', 'pwa', 'app')),
  occurred_at   timestamptz NOT NULL,
  received_at   timestamptz NOT NULL DEFAULT now(),
  props         jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX analytics_events_time_idx ON analytics_events USING brin (received_at);
CREATE INDEX analytics_events_event_time_idx ON analytics_events (event, received_at DESC);
CREATE INDEX analytics_events_anon_idx ON analytics_events (anonymous_id, received_at DESC);

CREATE TABLE app_releases (
  id            bigserial PRIMARY KEY,
  channel       text NOT NULL CHECK (channel IN ('web', 'android', 'ios')),
  version       text NOT NULL,
  build         integer NOT NULL DEFAULT 0,
  url           text NOT NULL,
  sha256        char(64) NOT NULL,
  min_shell     integer,
  size_bytes    bigint,
  notes         jsonb NOT NULL DEFAULT '[]'::jsonb,
  rollout       smallint NOT NULL DEFAULT 100 CHECK (rollout BETWEEN 0 AND 100),
  is_active     boolean NOT NULL DEFAULT true,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel, version, build)
);
CREATE INDEX app_releases_active_idx ON app_releases (channel, is_active, created_at DESC);

CREATE TABLE feature_flags (
  key          text PRIMARY KEY,
  value        jsonb NOT NULL,
  description  text,
  updated_by   uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE audit_logs (
  id              bigserial PRIMARY KEY,
  actor_admin_id  uuid REFERENCES admin_users(id) ON DELETE SET NULL,
  action          text NOT NULL,
  entity          text NOT NULL,
  entity_id       text,
  metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_time_idx ON audit_logs (created_at DESC);
CREATE INDEX audit_logs_entity_idx ON audit_logs (entity, entity_id, created_at DESC);

CREATE TABLE share_assets (
  id            bigserial PRIMARY KEY,
  asset_key     text NOT NULL UNIQUE,             -- 例如 lineup:{id}:{dataVersion}:{theme}
  kind          text NOT NULL,
  lineup_id     uuid REFERENCES lineups(id) ON DELETE CASCADE,
  data_version  text,
  storage_url   text NOT NULL,
  width         integer,
  height        integer,
  created_at    timestamptz NOT NULL DEFAULT now(),
  expires_at    timestamptz
);

-- ---------------------------------------------------------------------------
-- updated_at 触发器
-- ---------------------------------------------------------------------------

CREATE TRIGGER data_sources_set_updated_at BEFORE UPDATE ON data_sources FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER seasons_set_updated_at BEFORE UPDATE ON seasons FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER champions_set_updated_at BEFORE UPDATE ON champions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER traits_set_updated_at BEFORE UPDATE ON traits FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER items_set_updated_at BEFORE UPDATE ON items FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER augments_set_updated_at BEFORE UPDATE ON augments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER lineups_set_updated_at BEFORE UPDATE ON lineups FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER codes_set_updated_at BEFORE UPDATE ON codes FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER users_set_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER admin_users_set_updated_at BEFORE UPDATE ON admin_users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER feedback_set_updated_at BEFORE UPDATE ON feedback FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER feature_flags_set_updated_at BEFORE UPDATE ON feature_flags FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 种子：数据源
-- ---------------------------------------------------------------------------

INSERT INTO data_sources (id, name, kind, base_url, license_note, config) VALUES
  ('official_jcc', '腾讯金铲铲官方资料库', 'official', 'https://jcc.qq.com/data-js/basicConfig.js', '游戏数据与素材权利归原权利方；上线前确认使用许可', '{"mode":"public"}'),
  ('official_cdn', '腾讯游戏静态资料 CDN', 'official', 'https://game.gtimg.cn/images/lol/act/jkzlk/js', '游戏数据与素材权利归原权利方；上线前确认使用许可', '{"mode":"public"}'),
  ('dataj', '金铲铲大数据（第三方）', 'third_party', 'https://www.dataj.cc/api/web', '按第三方条款确认授权与调用限制', '{"mode":"public","rateLimitPerMinute":30}'),
  ('extra_manual', '运营整理的额外数据', 'manual', NULL, '仅使用有授权或可核验的来源，并保留来源标注', '{"kinds":["unlock","shop","pool","exp","ensemble"]}'),
  ('jcc_news', '腾讯金铲铲官网公告', 'news', 'https://jcc.qq.com', '仅展示公开公告并链接原文', '{"mode":"public"}'),
  ('internal', '站内自建数据', 'internal', NULL, '站点自有内容', '{"mode":"internal"}')
ON CONFLICT (id) DO NOTHING;

COMMIT;
