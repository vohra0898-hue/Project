# Canada GDP Industry Comparison

This is a simple Django project that compares two Canadian industries using GDP data from a CSV file.

The user selects two industries from the page, and the project shows:

- a line chart for both industries
- a bar chart for the yearly difference
- an option to download both charts as JPEG images

## Tools Used

- Python
- Django
- pandas
- Chart.js
- SQLite

## Project Structure

```text
Project/
|-- dashboard/
|   |-- services.py
|   |-- urls.py
|   |-- views.py
|-- data/
|   |-- project.csv
|-- gpd_dashboard/
|   |-- settings.py
|   |-- urls.py
|   |-- wsgi.py
|-- templates/
|   |-- index.html
|-- db.sqlite3
|-- manage.py
|-- requirements.txt
```

## Features

- Reads industry GDP data from `data/project.csv`
- Displays available industries in two dropdown lists
- Compares two different industries
- Shows the yearly difference between them
- Allows chart download as JPEG files

## How to Run

1. Install the required packages.

```powershell
pip install django pandas
```

2. Run the Django server.

```powershell
python manage.py runserver
```

Then open the project in a browser:

```text
http://127.0.0.1:8000/
```

## API Endpoint

The frontend fetches chart data from this endpoint:

```text
/api/?industry=FirstIndustry&industry=SecondIndustry
```

## Notes

- The database used is SQLite.
- The project depends on the CSV file being present in the `data` folder.

## Author

Student project for Python Programming 2.