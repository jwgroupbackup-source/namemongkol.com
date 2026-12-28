-- Synthetic bootstrap for legacy tables pre-dating the tracked migrations.
-- Loaded only by postgres.mjs into an in-memory Postgres database.
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated, service_role;
CREATE TABLE user_profiles(
  id uuid PRIMARY KEY REFERENCES auth.users, role text DEFAULT 'user', tier text DEFAULT 'free',
  credits integer DEFAULT 0, welcome_credits integer DEFAULT 30,
  welcome_credits_granted_at timestamptz DEFAULT now(), created_at timestamptz DEFAULT now()
);
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY member_read ON user_profiles FOR SELECT TO authenticated USING (auth.uid()=id);
GRANT SELECT ON user_profiles TO authenticated;
CREATE TABLE payment_history(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users,
  amount numeric, credits integer, session_id text UNIQUE, status text, created_at timestamptz DEFAULT now()
);
CREATE TABLE analysis_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid REFERENCES auth.users,
  type text, input_data jsonb, result_data jsonb, created_at timestamptz DEFAULT now());
CREATE TABLE credit_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users,
  type text, amount integer NOT NULL, description text, created_at timestamptz DEFAULT now());
CREATE TABLE user_action_events(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_name text,button_key text,
  page_path text, user_id uuid,session_id text,metadata jsonb, created_at timestamptz DEFAULT now());
ALTER TABLE payment_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_action_events ENABLE ROW LEVEL SECURITY;
