import logging

from app.agent import RadioResearchAgent


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(message)s",
)


def main():

    agent = RadioResearchAgent()

    query = (
        "Independent radio stations in the UK "
        "that play indie rock and alternative music"
    )

    print("\nStarting station discovery...\n")

    candidates = agent.discover_stations(
        query=query,
        max_stations=5,
    )

    print(f"\nFound {len(candidates)} stations.\n")

    for index, candidate in enumerate(candidates, start=1):

        print(f"\n{'=' * 60}")
        print(f"STATION {index}: {candidate.name}")
        print(f"Website: {candidate.website}")
        print(f"{'=' * 60}")

        try:
            station = agent.research_station(candidate)

            print("\nRESEARCH RESULT:")
            print(station.model_dump_json(indent=2))

        except Exception:
            logging.exception(
                "Failed to research station: %s",
                candidate.name,
            )


if __name__ == "__main__":
    main()