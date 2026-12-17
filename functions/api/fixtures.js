
export async function onRequest(context) {
const allowedLeagues = [
  "eng.1",
  "eng.2",
  "eng.3",
  "eng.4",
  "eng.5",
  "eng.fa",
  "eng.league_cup",
  "eng.trophy",
  "esp.1",
  "esp.2",
  "ita.1",
  "ger.1",
  "fra.1",
  "uefa.champions",
  "usa.1"
];

  const headers = {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*"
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

  try {
    const url = new URL(context.request.url);
    const league = url.searchParams.get("league") || "eng.1";

    if (!allowedLeagues.includes(league)) {
      throw new Error("Unsupported league");
    }

    const base = `https://site.api.espn.com/apis/site/v2/sports/soccer/${league}/scoreboard`;

    const start = url.searchParams.get("start");
    const end = url.searchParams.get("end");

    if (!/^\d{8}$/.test(start || "") || !/^\d{8}$/.test(end || "")) {
      throw new Error("Invalid fixture date range");
    }

    const startDate = new Date(
      Date.UTC(
        Number(start.slice(0, 4)),
        Number(start.slice(4, 6)) - 1,
        Number(start.slice(6, 8))
      )
    );

    const endDate = new Date(
      Date.UTC(
        Number(end.slice(0, 4)),
        Number(end.slice(4, 6)) - 1,
        Number(end.slice(6, 8))
      )
    );
    if (endDate < startDate) {
  throw new Error("End date cannot be before start date");
    }

    const days = [];

    for (
      const day = new Date(startDate);
      day <= endDate;
      day.setUTCDate(day.getUTCDate() + 1)
    ) {
      days.push(day.toISOString().slice(0, 10).replace(/-/g, ""));
    }

    if (days.length > 14) {
      throw new Error("Fixture date range is too large");
    }

    const currentResponses = await Promise.all(
      days.map(day => fetch(`${base}?dates=${day}&limit=500`))
    );

    if (currentResponses.some(response => !response.ok)) {
      throw new Error("Could not load all fixtures in the requested date range");
    }

    const dailyData = await Promise.all(
      currentResponses.map(response => response.json())
    );

    const currentData = dailyData[0] || {};

    currentData.events = [
      ...new Map(
        dailyData.flatMap(data => data.events || [])
          .map(match => [match.id, match])
      ).values()
    ];

    const now = new Date();
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - 45);

    const months = [0, 1, 2].map(offset =>
      new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - offset,
        1
      )).toISOString().slice(0, 7).replace("-", "")
    );

    const historyResponses = await Promise.all(
      months.map(month =>
        fetch(`${base}?dates=${month}&limit=500`)
          .catch(() => null)
      )
    );

    const historyData = await Promise.all(
      historyResponses.map(async response => {
        if (!response || !response.ok) {
          return { events: [] };
        }
        return response.json().catch(() => ({ events: [] }));
      })
    );

    const allResults = historyData.flatMap(
      data => data.events || []
    );

    const uniqueResults = [
      ...new Map(
        allResults.map(match => [match.id, match])
      ).values()
    ];

  const recentResults = uniqueResults.filter(match =>
  match.competitions?.[0]?.status?.type?.completed === true &&
  new Date(match.date) >= cutoff &&
  new Date(match.date) <= now
);

return new Response(
  JSON.stringify({
    ...currentData,
    recentResults,
    debug: {
      historicalMatchesFound: allResults.length,
      uniqueMatchesFound: uniqueResults.length,
      completedMatchesFound: recentResults.length
    }
  }),
  { status: 200, headers }
);

  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 502, headers }
    );
  }
}
