
export async function onRequestGet({ env }) {
  const token = env.SPORTMONKS_API_TOKEN;

  if (!token) {
    return Response.json(
      { success: false, error: "Sportmonks API secret is missing." },
      { status: 500 }
    );
  }

  try {
    const url =
      "https://api.sportmonks.com/v3/football/predictions/probabilities?per_page=5&include=type;fixture";

    const response = await fetch(url, {
      headers: {
        Authorization: token,
        Accept: "application/json"
      }
    });

    const data = await response.json();

    if (!response.ok) {
      return Response.json({
        success: false,
        status: response.status,
        error: data.message || data.error || "Sportmonks request failed."
      }, { status: response.status });
    }

    const predictions = (data.data || []).map(item => ({
      fixture_id: item.fixture_id,
      fixture: item.fixture?.name || "Fixture unavailable",
      prediction_type: item.type?.developer_name || item.type?.name || "Unknown",
      probabilities: item.predictions || {}
    }));

    return Response.json({
      success: true,
      message: "Sportmonks connection successful.",
      total_returned: predictions.length,
      predictions
    });

  } catch (error) {
    return Response.json({
      success: false,
      error: "Could not connect to Sportmonks."
    }, { status: 502 });
  }
}
