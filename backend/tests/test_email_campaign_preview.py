
import uuid
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

from app.services.email_campaign_service import EmailCampaignService


def make_station():
    return SimpleNamespace(
        name="Indie Wave Radio",
        website="https://indiewave.example",
        email="radio@example.com",
        phone="+441234567890",
        country="United Kingdom",
        city="London",
        genres=["Indie", "Alternative"],
        language="English",
        description="Independent music radio station",
        contact_page_url="https://indiewave.example/contact",
    )


def make_campaign():
    return SimpleNamespace(
        id=uuid.uuid4(),
        name="New Release Campaign",
        subject="New music from {{artist_name}} for {{station_name}}",
        message=(
            "Hello {{station_name}},\n\n"
            "{{artist_name}} has released {{release_title}}.\n"
            "Listen here: {{music_link}}\n"
            "Website: {{station_website}}"
        ),
        status="draft",
        template_variables={
            "artist_name": "Awdrisyaw",
            "release_title": "New Horizons",
            "music_link": "https://music.example/track",
        },
    )


def make_recipient(station=None, station_id=None):
    return SimpleNamespace(
        id=uuid.uuid4(),
        campaign_id=uuid.uuid4(),
        station_id=station_id,
        recipient_email="radio@example.com",
        status="pending",
        station=station,
    )


def make_db(campaign, recipients):
    db = MagicMock()
    db.get.return_value = campaign
    db.scalars.return_value.all.return_value = recipients
    return db


@patch(
    "app.services.email_campaign_service.EmailSuppressionService.is_suppressed",
    return_value=False,
)
def test_preview_campaign_renders_artist_and_station_variables(
    mock_suppressed,
):
    campaign = make_campaign()
    station = make_station()
    recipient = make_recipient(
        station=station,
        station_id=uuid.uuid4(),
    )
    db = make_db(campaign, [recipient])

    result = EmailCampaignService.preview_campaign(
        db=db,
        campaign_id=campaign.id,
    )

    preview = result["sample_render"]

    assert preview["subject"] == (
        "New music from Awdrisyaw for Indie Wave Radio"
    )
    assert "Hello Indie Wave Radio" in preview["message"]
    assert "New Horizons" in preview["message"]
    assert "https://indiewave.example" in preview["message"]
    assert preview["missing_variables"] == []
    assert preview["complete"] is True

    assert result["total_recipients"] == 1
    assert result["eligible_recipients"] == 1
    assert result["station_recipients"] == 1
    assert result["test_recipients"] == 0
    assert result["ready_for_approval"] is True

    mock_suppressed.assert_called_once_with(
        db,
        recipient.recipient_email,
    )


@patch(
    "app.services.email_campaign_service.EmailSuppressionService.is_suppressed",
    return_value=False,
)
def test_preview_campaign_reports_missing_variables(
    mock_suppressed,
):
    campaign = make_campaign()
    campaign.message = (
        "Hello {{station_name}}. "
        "Contact {{contact_name}}."
    )

    recipient = make_recipient(
        station=None,
        station_id=None,
    )
    db = make_db(campaign, [recipient])

    result = EmailCampaignService.preview_campaign(
        db=db,
        campaign_id=campaign.id,
    )

    preview = result["sample_render"]

    assert preview["subject"] == (
        "New music from Awdrisyaw for "
    )
    assert "Contact ." in preview["message"]
    assert "contact_name" in preview["missing_variables"]
    assert "station_name" in preview["missing_variables"]
    assert preview["complete"] is False

    assert result["test_recipients"] == 1
    assert result["station_recipients"] == 0


@patch(
    "app.services.email_campaign_service.EmailSuppressionService.is_suppressed",
    return_value=False,
)
def test_preview_campaign_preserves_existing_response_fields(
    mock_suppressed,
):
    campaign = make_campaign()

    station_recipient = make_recipient(
        station=make_station(),
        station_id=uuid.uuid4(),
    )
    test_recipient = make_recipient(
        station=None,
        station_id=None,
    )
    db = make_db(
        campaign,
        [station_recipient, test_recipient],
    )

    result = EmailCampaignService.preview_campaign(
        db=db,
        campaign_id=campaign.id,
    )

    assert result["campaign_id"] == str(campaign.id)
    assert result["campaign_name"] == campaign.name
    assert result["status"] == "draft"
    assert result["subject"] == campaign.subject
    assert result["total_recipients"] == 2
    assert result["eligible_recipients"] == 2
    assert result["suppressed_recipients"] == 0
    assert result["station_recipients"] == 1
    assert result["test_recipients"] == 1
    assert result["ready_for_approval"] is True
    assert "sample_render" in result
