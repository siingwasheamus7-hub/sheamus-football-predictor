
export async function onRequest(context) {
  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "public, max-age=600"
  };

  if (context.request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...headers,
        "Access-Control-Allow-Methods": "GET, OPTIONS"
      }
    });
  }

  const competitions = [
    {
      id: 4720,
      name: "CAF Champions League",
      category: "African Clubs",
      season: "2026-2027",
      type: "next"
    },
    {
      id: 5057,
      name: "CAF Confederation Cup",
      category: "African Clubs",
      season: "2026-2027",
      type: "next"
    },
    {
      id: 4496,
      name: "Africa Cup of Nations",
      category: "National Teams",
      season: "2025",
      type: "season"
    }
  ];

  const api = "https://www.thesportsdb.com/api/v1/json/123/";

  function score(value) {
    if (value === null || value === undefined || value === "") {
      return null;
    }
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }


function convertEvent(event) {
  const sourceStatus = String(event.strStatus || "").trim();
  const normalizedStatus = sourceStatus.toLowerCase();

  let shortStatus = "NS";

  if (/finished|full time|^ft$|after extra time|after penalties/.test(normalizedStatus)) {
    shortStatus = "FT";
  } else if (/first half|1st half/.test(normalizedStatus)) {
    shortStatus = "1H";
  } else if (/half time|halftime/.test(normalizedStatus)) {
    shortStatus = "HT";
  } else if (/second half|2nd half/.test(normalizedStatus)) {
    shortStatus = "2H";
  } else if (/extra time/.test(normalizedStatus)) {
    shortStatus = "ET";
  } else if (/in progress|live/.test(normalizedStatus)) {
    shortStatus = "LIVE";
  }

  const finished = shortStatus === "FT";
  const date = event.strTimestamp || event.dateEvent || null;

  return {
    fixture: {
      id: event.idEvent,
      date,
      status: {
        short: shortStatus,
        long: sourceStatus || (finished ? "Match Finished" : "Not Started")
      },
      venue: {
        name: event.strVenue || "Venue not available"
      },
      timezone: "Africa/Lusaka"
    },
    league: {
      id: Number(event.idLeague),
      name: event.strLeague,
      country: "Africa",
      season: event.strSeason,
      logo: event.strLeagueBadge || null
    },
    teams: {
      home: {
        id: event.idHomeTeam || null,
        name: event.strHomeTeam,
        logo: event.strHomeTeamBadge || null
      },
      away: {
        id: event.idAwayTeam || null,
        name: event.strAwayTeam,
        logo: event.strAwayTeamBadge || null
      }
    },
    goals: {
      home: score(event.intHomeScore),
      away: score(event.intAwayScore)
    },
    score: {
      fulltime: {
        home: score(event.intHomeScore),
        away: score(event.intAwayScore)
      }
    },
    competitionCategory:
      competitions.find(c => c.id === Number(event.idLeague))?.category
  };
}


  try {
    const cache = caches.default;
    const cacheKey = new Request(
      new URL("/api/africa-cache-v5", context.request.url)
    );

    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    const requests = competitions.map(async competition => {
      const endpoint = competition.type === "next"
        ? "eventsnextleague.php"
        : "eventsseason.php";

      const url = new URL(api + endpoint);
      url.searchParams.set("id", competition.id);

      if (competition.type === "season") {
        url.searchParams.set("s", competition.season);
      }

      const pastUrl = new URL(api + "eventspastleague.php");
pastUrl.searchParams.set("id", competition.id);

const [upcomingResponse, pastResponse] = await Promise.all([
  fetch(url.toString()),
  fetch(pastUrl.toString())
]);

if (!upcomingResponse.ok) {
  throw new Error(competition.name + " upcoming request failed");
}

const upcomingData = await upcomingResponse.json();

let pastEvents = [];

if (pastResponse.ok) {
  const pastData = await pastResponse.json();
  pastEvents = pastData.events || [];
}

return {
  upcoming: (upcomingData.events || []).map(convertEvent),
  recent: pastEvents
    .map(convertEvent)
    .filter(event =>
      event.fixture.status.short === "FT" &&
      event.goals.home !== null &&
      event.goals.away !== null
    )
};

  });

    const results = await Promise.all(requests);

const fixtures = results.flatMap(item => item.upcoming);
const recentResults = results.flatMap(item => item.recent);

    fixtures.sort((a, b) =>
      new Date(a.fixture.date || 0) -
      new Date(b.fixture.date || 0)
    );
const result = new Response(JSON.stringify({
  success: true,
  message: "African football data loaded successfully",
  source: "TheSportsDB",
  total: fixtures.length,
  competitions,
  fixtures,
  recentResults
}), {
  status: 200,
  headers
});

await cache.put(cacheKey, result.clone());

return result;

} catch (error) {
  return new Response(JSON.stringify({
    success: false,
    error: error.message
  }), {
    status: 500,
    headers: {
      ...headers,
      "Cache-Control": "no-store"
    }
  });
}
}
    
