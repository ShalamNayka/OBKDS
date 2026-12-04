"""Public 'Request a Demo' form + admin view of submissions."""
from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..deps import DbSession, ManagerUser
from ..models import DemoRequest
from ..schemas import DemoRequestIn, DemoRequestOut, DemoStatusUpdate
from ..services.common import log_action, manager_ids, notify

router = APIRouter(tags=["demo requests"])


@router.post("/api/public/demo-requests", response_model=DemoRequestOut, status_code=status.HTTP_201_CREATED)
def submit_demo_request(body: DemoRequestIn, db: DbSession) -> DemoRequest:
    req = DemoRequest(**body.model_dump())
    req.email = req.email.lower()
    db.add(req)
    db.flush()
    notify(db, manager_ids(db), "New demo request",
           f"{req.full_name} from {req.company} ({req.company_size}) requested a demo.", "info", "/app/demo-requests")
    log_action(db, None, "demo_request", "demo_request", req.id, {"company": req.company})
    db.commit()
    return req


@router.get("/api/demo-requests", response_model=list[DemoRequestOut])
def list_demo_requests(db: DbSession, _: ManagerUser) -> list[DemoRequest]:
    return list(db.scalars(select(DemoRequest).order_by(DemoRequest.created_at.desc())))


@router.patch("/api/demo-requests/{request_id}", response_model=DemoRequestOut)
def update_demo_request(request_id: int, body: DemoStatusUpdate, db: DbSession, user: ManagerUser) -> DemoRequest:
    req = db.get(DemoRequest, request_id)
    if not req:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demo request not found")
    req.status = body.status
    log_action(db, user, "update_status", "demo_request", req.id, {"status": body.status})
    db.commit()
    return req
