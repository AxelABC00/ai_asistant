from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ai_assistant.api.routes_cases import router as cases_router
from ai_assistant.api.routes_qa import router as qa_router
from ai_assistant.api.routes_report import router as report_router

app = FastAPI(title="AI Assistant API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(cases_router, prefix="/cases", tags=["cases"])
app.include_router(report_router, prefix="/report", tags=["report"])
app.include_router(qa_router, prefix="/qa", tags=["qa"])


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}
