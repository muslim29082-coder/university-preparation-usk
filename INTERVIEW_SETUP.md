# Interview Studio preview

Open /dashboard/interview from the dashboard after signing in. No camera or microphone permission is requested until the student starts a session. Camera and mic can be independently disabled. Preview, sound activity and frame changes are computed locally. Optional recordings are temporary browser blobs only. Frame changes reflect all scene changes (including light and background) and are not pose, gaze or emotion detection. No recordings are sent to Supabase or OpenAI. Speech can be read aloud using browser voices; the student manually enters an answer. Device-specific playback, microphone levels and browser permissions require testing on iPad.

Cloud feedback is disabled by default. To enable on a **separate preview deployment**:
- Set up the fork's own Supabase and Vercel project with authentication; do not assume original member data or secrets are available. Restrict enrollment to approved members before inviting students.
- Apply supabase/interview-quota.sql in that project. It permits 5 calls per signed-in account per UTC day, 100 total per day. Failed provider calls count toward quota to avoid cost amplification. The SQL stores request counts and UUIDs; schedule retention cleanup before production.
- Configure server-only OPENAI_API_KEY, SUPABASE_SERVICE_ROLE_KEY, INTERVIEW_AI_MODEL (a supported Chat Completions model), and INTERVIEW_AI_ENABLED=true in Vercel, together with existing public Supabase URL and publishable key. Never commit secrets. Configure provider billing limits/alerts and verify the privacy terms and requirements for minor users before enabling the optional AI feature. Provider retention may apply even with store=false. Do not send names or private information.
- Test unauthenticated, expired session, missing configuration, quota exhaustion, consent, data limits, camera denial, stop, navigation cleanup, mobile Safari, and switching language. Do not use feedback for admissions scoring.

Remaining work: pose landmarks and on-device speech recognition, cross-device private history, invitation/role administration, and real-device QA. Current version is a development branch, not a live deployment.
