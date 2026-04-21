from pathlib import Path
import csv
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
FILE_PATH = BASE_DIR / "data" / "project.csv"


def load_data():
    with open(FILE_PATH, "r", encoding="latin1", newline="") as file_obj:
        rows = list(csv.reader(file_obj))

    years_index = next(
        (index for index, row in enumerate(rows) if row and row[0].strip() == "Estimates"),
        None,
    )

    if years_index is None:
        return pd.DataFrame(columns=["industry", "year", "value"])

    year_values = [value.strip() for value in rows[years_index][1:] if value.strip()]
    industry_rows = []

    for row in rows[years_index + 2:]:
        if not row:
            continue

        industry = row[0].strip()

        if not industry or industry in {"Footnotes:", "Symbol legend:"}:
            break

        values = row[1:1 + len(year_values)]
        if not values:
            continue

        if not any(value.strip() and value.strip() != ".." for value in values):
            continue

        industry_rows.append([industry, *values])

    if not industry_rows:
        return pd.DataFrame(columns=["industry", "year", "value"])

    df = pd.DataFrame(industry_rows, columns=["industry", *year_values])
    df = df.melt(id_vars=["industry"], var_name="year", value_name="value")
    df["value"] = df["value"].astype(str).str.replace(",", "", regex=False)
    df["value"] = pd.to_numeric(df["value"], errors="coerce")

    return df.dropna(subset=["value"])


def get_chart_data(selected):
    df = load_data()

    if df.empty:
        return {
            "years": [],
            "series": [],
            "error": "The CSV file does not contain industry rows."
        }

    df = df[df["industry"].isin(selected)]

    years = sorted(df["year"].unique())

    series = []

    for industry in selected:
        temp = df[df["industry"] == industry]
        temp = temp.set_index("year").reindex(years)

        values = []
        for v in temp["value"]:
            values.append(None if pd.isna(v) else float(v))

        series.append({
            "label": industry,
            "data": values
        })

    return {
        "years": years,
        "series": series
    }