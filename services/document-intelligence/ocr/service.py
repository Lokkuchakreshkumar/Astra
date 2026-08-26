from pathlib import Path

from .engine import create_ocr_engine
from .pdf import pdf_to_images


class OCRService:
    """
    Reusable OCR service for image and PDF documents.
    """

    def __init__(self):
        self.engine = create_ocr_engine()

    def _process_image(self, image):
        result = self.engine.predict(image)

        if not result:
            return []

        data = result[0]

        texts = data["rec_texts"]
        scores = data["rec_scores"]
        boxes = data["rec_boxes"]

        blocks = []

        for text, score, box in zip(texts, scores, boxes):
            blocks.append({
                "text": text,
                "confidence": float(score),
                "bbox": [int(x) for x in box],
            })

        return blocks

    def extract_image(self, image_path: str) -> dict:
        """
        Extract OCR from a single image.
        """

        blocks = self._process_image(image_path)

        return {
            "source": image_path,
            "pages": [
                {
                    "page": 1,
                    "text": self._build_text(blocks),
                    "blocks": blocks,
                }
            ],
        }

    def extract_pdf(self, pdf_path: str, scale: float = 2.0) -> dict:
        """
        Extract OCR from every page of a PDF.
        """

        images = pdf_to_images(
            pdf_path,
            scale=scale,
        )

        pages = []

        for page_number, image in enumerate(images, start=1):
            blocks = self._process_image(image)

            pages.append({
                "page": page_number,
                "text": self._build_text(blocks),
                "blocks": blocks,
            })

        return {
            "source": pdf_path,
            "pages": pages,
        }

    @staticmethod
    def _build_text(blocks: list[dict]) -> str:
        return "\n".join(
            block["text"]
            for block in blocks
        )

    def extract(self, file_path: str) -> dict:
        """
        Automatically choose image or PDF processing.
        """

        suffix = Path(file_path).suffix.lower()

        if suffix == ".pdf":
            return self.extract_pdf(file_path)

        if suffix in {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff", ".tif"}:
            return self.extract_image(file_path)

        raise ValueError(
            f"Unsupported document format: {suffix}"
        )
