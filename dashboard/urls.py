from django.urls import path
from .views import index, api_data

urlpatterns = [
    path("", index),
    path("api/", api_data),
]