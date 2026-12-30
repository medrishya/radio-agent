# Radio Research

A full-stack radio-station research and email outreach platform. The
application helps discover and research radio stations, organize station
records, manage reusable email templates, create campaigns, preview
personalized messages, send test emails, approve live campaigns, and
monitor delivery analytics.

## Features

- **Station discovery and research** using Tavily search/extraction
  and an LLM accessed through OpenRouter.
- **Station directory** with searchable records and filters such as
  country, city, genre, language, website, and email evidence.
- **Email evidence tracking** with candidate addresses, source URLs,
  snippets, and evidence labels. These labels describe the available
  evidence; they do not guarantee mailbox deliverability.
- **Campaign management** for creating and managing outreach campaigns
  and recipients.
- **Reusable campaign templates** with editable subject/message
  content, supported variables, and sample previews.
- **Personalized email preview** to inspect rendered content and
  identify missing variables before sending.
- **Test email sending** through Resend.
- **Live campaign approval and launch safeguards** to separate
  approval from actual sending.
- **Campaign analytics** for recipient status, delivery, bounce,
  complaint, and failure tracking.
- **Background processing** using Redis and Celery for asynchronous
  work.

## Technology stack

### Backend

- Python
- FastAPI
- SQLAlchemy
- PostgreSQL
- Alembic
- Redis
- Celery
- Tavily
- OpenRouter / LangChain
- Resend

### Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Lucide React

> Keep the versions in the project's dependency files as the source of
> truth. This README intentionally does not pin package versions.

### 7. External API setup

### Resend email setup

To use test emails and live campaigns:

1.  Create a Resend account.
2.  Add and verify a sending domain.
3.  Create an API key and configure it in the backend environment.
4.  Configure the application's sender address using a verified domain.
5.  Configure the Resend webhook to point to the backend webhook
    endpoint implemented by the project. The current project workflow
    uses a Resend webhook route at `/webhooks/resend`; confirm the full
    public URL and supported event types in the backend router before
    configuring it.
6.  Use a public HTTPS URL for production webhooks. For local
    development, use a secure tunnel if you need Resend to reach your
    local server.
7.  Verify webhook signature handling and delivery-event persistence
    before relying on campaign analytics.

Test emails are real emails sent through Resend. A test email does not
launch a campaign. Live campaign approval and live launch are separate
actions; launching a live campaign queues real messages for the approved
recipients.

### OpenRouter

- Create an API key.
- Select a model available to your account.
- Set `OPENROUTER_API_KEY` and `OPENROUTER_MODEL`.
- Keep the configured base URL aligned with the OpenRouter-compatible
  endpoint used by the backend.

### Tavily

- Create an API key.
- Set `TAVILY_API_KEY`.
- Review the configured search depth, extraction depth, and result
  limits in the backend settings.

Research quality and API usage depend on the selected model, Tavily
plan, source website quality, and the research prompts. Review source
URLs and evidence before using discovered contact details for outreach.

## ENVIRONMENT SETTINGS

- Run `cd radio-agent` on your terminal.
- Run `cp .env.example .env && cp backend/.env.example backend/.env && cp frontend/.env.example frontend/.env`
  in project root.
- Paste in your respective API KEYS and settings for the external APIS.

## 9. Run the application locally using docker

1. To run the project now -> `docker compose up --build -d`
2. To check the logs -> `docker compose ps`
3. To view all the service logs -> `docker compose logs -f`

That's all, go to `http://localhost:3000` on your browser.

### Best of luck for finding radio music leads and your music journey!
