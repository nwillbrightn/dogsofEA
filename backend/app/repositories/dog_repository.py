from __future__ import annotations

from sqlalchemy import Text, cast, func, or_
from sqlalchemy.orm import joinedload, selectinload

from app.extensions import db
from app.models.dog_detail import DogDetail
from app.models.dog_photo import DogPhoto
from app.models.user import User
from app.utils.security import utc_now


def _json_field_as_lower_text(column, key: str):
    """Dialect-safe extraction of a top-level JSON string attribute for MySQL/MariaDB and SQLite."""
    dialect_name = db.session.get_bind().dialect.name
    extracted = func.json_extract(column, f"$.{key}")
    if dialect_name in {"mysql", "mariadb"}:
        extracted = func.json_unquote(extracted)
    return func.lower(cast(extracted, Text))


class DogRepository:
    @staticmethod
    def add(dog: DogDetail) -> DogDetail:
        db.session.add(dog)
        return dog

    @staticmethod
    def get_by_id(dog_id: str) -> DogDetail | None:
        return (
            db.session.query(DogDetail)
            .options(joinedload(DogDetail.owner), selectinload(DogDetail.photos))
            .filter(DogDetail.id == dog_id, DogDetail.deleted_at.is_(None))
            .first()
        )

    @staticmethod
    def soft_delete(dog: DogDetail) -> None:
        dog.deleted_at = utc_now()

    @staticmethod
    def add_photo(photo: DogPhoto) -> DogPhoto:
        db.session.add(photo)
        return photo

    @staticmethod
    def get_photo_by_id(photo_id: str) -> DogPhoto | None:
        return (
            db.session.query(DogPhoto)
            .options(joinedload(DogPhoto.dog))
            .filter(DogPhoto.id == photo_id)
            .first()
        )

    @staticmethod
    def clear_primary_photos(dog_id: str) -> None:
        (
            db.session.query(DogPhoto)
            .filter(DogPhoto.dog_id == dog_id, DogPhoto.is_primary.is_(True))
            .update({DogPhoto.is_primary: False}, synchronize_session="fetch")
        )

    @staticmethod
    def delete_photo(photo: DogPhoto) -> None:
        db.session.delete(photo)

    @staticmethod
    def search(
        *,
        q: str | None = None,
        vaccine: str | None = None,
        breed: str | None = None,
        location: str | None = None,
        dob: str | None = None,
        dob_from: str | None = None,
        dob_to: str | None = None,
        unnamed_only: bool = False,
        for_sale_only: bool = False,
        currency: str | None = None,
        account_type: str | None = None,
        owner_id: str | None = None,
        sort: str = "newest",
        page: int = 1,
        per_page: int = 12,
    ) -> tuple[list[DogDetail], int]:
        query = (
            db.session.query(DogDetail)
            .join(User, DogDetail.owner_id == User.id)
            .options(joinedload(DogDetail.owner), selectinload(DogDetail.photos))
            .filter(
                DogDetail.deleted_at.is_(None),
                User.is_active.is_(True),
                User.deleted_at.is_(None),
            )
        )

        if owner_id:
            query = query.filter(DogDetail.owner_id == owner_id)

        if unnamed_only:
            query = query.filter(DogDetail.name.is_(None))

        if for_sale_only:
            query = query.filter(
                _json_field_as_lower_text(DogDetail.meta_data, "for_sale").in_(
                    ["true", "1"]
                )
            )

        if currency:
            query = query.filter(
                _json_field_as_lower_text(DogDetail.meta_data, "currency")
                == currency.lower()
            )

        if account_type:
            query = query.filter(User.account_type == account_type.lower())

        if dob:
            query = query.filter(DogDetail.dob == dob)
        if dob_from:
            query = query.filter(DogDetail.dob >= dob_from)
        if dob_to:
            query = query.filter(DogDetail.dob <= dob_to)

        if vaccine:
            pattern = f"%{vaccine.lower()}%"
            query = query.filter(
                func.lower(cast(DogDetail.vaccines, Text)).like(pattern)
            )

        if breed:
            pattern = f"%{breed.lower()}%"
            query = query.filter(
                _json_field_as_lower_text(DogDetail.meta_data, "breed").like(pattern)
            )

        if location:
            pattern = f"%{location.lower()}%"
            query = query.filter(
                _json_field_as_lower_text(DogDetail.meta_data, "location").like(pattern)
            )

        if q:
            pattern = f"%{q.lower()}%"
            query = query.filter(
                or_(
                    func.lower(func.coalesce(DogDetail.name, "")).like(pattern),
                    func.lower(func.coalesce(DogDetail.description, "")).like(pattern),
                    func.lower(cast(DogDetail.vaccines, Text)).like(pattern),
                    func.lower(cast(DogDetail.meta_data, Text)).like(pattern),
                    func.lower(User.display_name).like(pattern),
                    func.lower(User.username).like(pattern),
                    func.lower(func.coalesce(User.kennel_name, "")).like(pattern),
                )
            )

        total = query.count()

        if sort == "oldest":
            query = query.order_by(DogDetail.created_at.asc(), DogDetail.id.asc())
        elif sort == "dob_desc":
            query = query.order_by(DogDetail.dob.desc(), DogDetail.created_at.desc())
        elif sort == "dob_asc":
            query = query.order_by(DogDetail.dob.asc(), DogDetail.created_at.desc())
        elif sort == "name_asc":
            query = query.order_by(
                DogDetail.name.is_(None).asc(),
                func.lower(func.coalesce(DogDetail.name, "")).asc(),
                DogDetail.created_at.desc(),
            )
        else:
            query = query.order_by(DogDetail.created_at.desc(), DogDetail.id.desc())

        items = query.offset((page - 1) * per_page).limit(per_page).all()
        return items, total
