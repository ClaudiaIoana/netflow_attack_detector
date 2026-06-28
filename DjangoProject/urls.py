"""
URL configuration for DjangoProject project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.urls import path

from flows.views import NetworkFlowPredictView, NetworkFlowBatchView, BatchMetaView, LiveTelemetryFeedView, \
    ResetLiveStreamView, LiveStreamPredictView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/flows/', NetworkFlowBatchView.as_view(), name='flow-batch'),
    path('api/flows/meta/', BatchMetaView.as_view(), name='flow-meta'),
    path('api/flows/predict/', NetworkFlowPredictView.as_view(), name='flow-predict'),
    path('api/live/feed/', LiveTelemetryFeedView.as_view(), name='live-feed'),
    path('api/live/predict/', LiveStreamPredictView.as_view(), name='live-predict'),  # User-triggered GAT view
    path('api/live/reset/', ResetLiveStreamView.as_view(), name='live-reset'),
]
