from sqlalchemy import select

from app.core.database import SessionLocal
from app.models import EmailCampaignTemplate


DEFAULT_TEMPLATES = [
    {
        "name": "Festival Submission",
        "category": "festival_submission",
        "description": "Submit an artist or music release for festival consideration.",
        "subject": "Festival Submission – {{artist_name}}",
        "message": """Hi {{contact_name}},

I hope you're doing well.

I'm reaching out to submit my music for consideration at {{station_name}}.

I'm an independent artist from Nepal, releasing original music across Nepali and English genres.

You can listen to my music here:
{{music_link}}

My latest release:
{{release_link}}

I'd appreciate the opportunity to have my music considered for your upcoming festival or event.

Thank you for your time.

Best regards,
{{artist_name}}
{{artist_website}}""",
    },
    {
        "name": "Radio Airplay Request",
        "category": "radio_airplay",
        "description": "Pitch a music release to radio stations for airplay consideration.",
        "subject": "Music Submission for Airplay – {{artist_name}}",
        "message": """Hi {{contact_name}},

I'm reaching out to introduce my music and ask whether you'd consider my latest release for airplay on {{station_name}}.

I'm an independent singer-songwriter from Nepal, creating original music in Nepali and English.

Listen here:
{{music_link}}

Latest release:
{{release_link}}

I'd be grateful if you could give it a listen and consider it for your programming.

Thank you for your time and consideration.

Best regards,
{{artist_name}}
{{artist_website}}""",
    },
    {
        "name": "New Music Release",
        "category": "new_music_release",
        "description": "Announce a new single, EP, or album to radio contacts.",
        "subject": "New Release: {{release_title}} – {{artist_name}}",
        "message": """Hi {{contact_name}},

I wanted to share my latest release, {{release_title}}, with you.

I'm an independent artist from Nepal, and I'd love for you to discover this new track.

Listen here:
{{music_link}}

Music video:
{{video_link}}

If you think it could be a fit for {{station_name}}, I'd really appreciate your consideration.

Thanks for listening.

Best regards,
{{artist_name}}
{{artist_website}}""",
    },
    {
        "name": "Follow-up Email",
        "category": "follow_up",
        "description": "Politely follow up on a previous music submission.",
        "subject": "Following Up – {{artist_name}} Music Submission",
        "message": """Hi {{contact_name}},

I hope you're doing well.

I wanted to follow up on my previous email regarding my music submission to {{station_name}}.

I understand you may have a busy schedule. If you've had a chance to listen, I'd appreciate any feedback or consideration for airplay.

Here's the link again:
{{music_link}}

Thank you for your time.

Best regards,
{{artist_name}}
{{artist_website}}""",
    },
    {
        "name": "Booking Inquiry",
        "category": "booking_inquiry",
        "description": "Inquire about performing opportunities or booking availability.",
        "subject": "Performance Opportunity Inquiry – {{artist_name}}",
        "message": """Hi {{contact_name}},

I'm reaching out to ask about potential performance opportunities with {{station_name}}.

I'm an independent artist from Nepal, performing original music in Nepali and English.

You can explore my music here:
{{music_link}}

Live performance video:
{{video_link}}

I'd love to learn whether there are any upcoming events or opportunities where my music might be a good fit.

Thank you for your time.

Best regards,
{{artist_name}}
{{artist_website}}""",
    },
]


def seed_templates():
    db = SessionLocal()

    try:
        created = 0

        for template_data in DEFAULT_TEMPLATES:
            existing = db.scalar(
                select(EmailCampaignTemplate).where(
                    EmailCampaignTemplate.name == template_data["name"],
                    EmailCampaignTemplate.is_system.is_(True),
                )
            )

            if existing:
                continue

            template = EmailCampaignTemplate(
                **template_data,
                is_system=True,
                is_active=True,
            )

            db.add(template)
            created += 1

        db.commit()

        print(f"Template seeding complete. Created {created} templates.")

    except Exception:
        db.rollback()
        raise

    finally:
        db.close()


if __name__ == "__main__":
    seed_templates()