
import re


class EmailTemplateRenderer:

    VARIABLE_PATTERN = re.compile(
        r"\{\{\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*\}\}"
    )

    SUPPORTED_VARIABLES = {
        # Radio station information
        "station_name",
        "station_website",
        "station_email",
        "station_phone",
        "station_country",
        "station_city",
        "station_genres",
        "station_language",
        "station_description",
        "station_contact_page_url",

        # Contact information
        "contact_name",

        # Artist information
        "artist_name",
        "artist_website",

        # Music and release information
        "music_link",
        "release_link",
        "release_title",
        "video_link",
    }

    @classmethod
    def extract_variables(cls, text: str) -> set[str]:
        return set(
            cls.VARIABLE_PATTERN.findall(text or "")
        )

    @classmethod
    def validate_variables(
        cls,
        subject: str,
        message: str,
    ) -> dict:

        variables = (
            cls.extract_variables(subject)
            | cls.extract_variables(message)
        )

        unsupported = variables - cls.SUPPORTED_VARIABLES

        return {
            "valid": len(unsupported) == 0,
            "variables": sorted(variables),
            "unsupported_variables": sorted(unsupported),
        }

    @classmethod
    def render_text(
        cls,
        text: str,
        values: dict,
    ) -> str:

        def replace(match):
            variable = match.group(1)
            value = values.get(variable)

            if value is None:
                return ""

            if isinstance(value, (list, tuple, set)):
                return ", ".join(str(item) for item in value)

            return str(value)

        return cls.VARIABLE_PATTERN.sub(
            replace,
            text or "",
        )

    @classmethod
    def render(
        cls,
        subject: str,
        message: str,
        values: dict,
    ) -> dict:

        validation = cls.validate_variables(
            subject=subject,
            message=message,
        )

        if not validation["valid"]:
            raise ValueError(
                "Unsupported template variables: "
                + ", ".join(validation["unsupported_variables"])
            )

        missing = [
            variable
            for variable in validation["variables"]
            if values.get(variable) is None
            or str(values.get(variable)).strip() == ""
        ]

        return {
            "subject": cls.render_text(subject, values),
            "message": cls.render_text(message, values),
            "variables": validation["variables"],
            "missing_variables": sorted(missing),
            "complete": len(missing) == 0,
        }
