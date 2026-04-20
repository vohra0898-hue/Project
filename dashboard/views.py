from django.shortcuts import render
from django.http import JsonResponse
from .services import load_data, get_chart_data


def index(request):
    df = load_data()
    industries = sorted(df["industry"].unique()) if not df.empty else []

    return render(request, "index.html", {
        "industries": industries,
        "data_error": "The current CSV file does not include industry rows." if not industries else "",
    })


def api_data(request):
    industries = list(dict.fromkeys(request.GET.getlist("industry")))

    if len(industries) != 2:
        return JsonResponse({"error": "Select exactly two different industries"}, status=400)

    data = get_chart_data(industries)
    if data.get("error"):
        return JsonResponse(data, status=400)

    return JsonResponse(data)