from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import HTMLResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.services.email_suppression_service import EmailSuppressionService
from app.services.unsubscribe_service import UnsubscribeService


router = APIRouter(tags=["Email Unsubscribe"])


def get_email_from_token(token: str) -> str:
    try:
        return UnsubscribeService.verify_token(token)
    except (ValueError, RuntimeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid or expired unsubscribe link.",
        )


@router.get(
    "/unsubscribe/{token}",
    response_class=HTMLResponse,
)
def unsubscribe_confirmation(token: str):
    get_email_from_token(token)

    return """
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Unsubscribe</title>
        <style>
            body {
                font-family: Arial, sans-serif;
                background: #f4f6f8;
                display: flex;
                align-items: center;
                justify-content: center;
                min-height: 100vh;
                margin: 0;
            }
            .container {
                background: white;
                padding: 36px;
                border-radius: 12px;
                max-width: 420px;
                width: calc(100% - 48px);
                box-shadow: 0 4px 20px rgba(0,0,0,0.08);
                text-align: center;
            }
            h2 { color: #222; }
            p { color: #666; line-height: 1.6; }
            button {
                background: #34726d;
                color: white;
                border: 0;
                border-radius: 6px;
                padding: 13px 24px;
                font-size: 15px;
                cursor: pointer;
                margin-top: 12px;
            }
            button:hover { opacity: 0.9; }
        </style>
    </head>
    <body>
        <div class="container">
            <h2>Unsubscribe from emails</h2>
            <p>
                Are you sure you want to stop receiving these emails?
            </p>
            <form method="POST">
                <button type="submit">Confirm unsubscribe</button>
            </form>
        </div>
    </body>
    </html>
    """


@router.post("/unsubscribe/{token}")
def unsubscribe(
    token: str,
    db: Session = Depends(get_db),
):
    email = get_email_from_token(token)

    try:
        EmailSuppressionService.suppress(
            db=db,
            email=email,
            reason="unsubscribe",
            source="recipient_unsubscribe",
            details="Recipient unsubscribed using their personalized email link.",
        )

        return {
            "status": "success",
            "message": "You have been successfully unsubscribed.",
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to process your unsubscribe request. Please try again.",
        )
