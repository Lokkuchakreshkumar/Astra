from paddleocr import PaddleOCR


def create_ocr_engine() -> PaddleOCR:
    """
    Create and configure the PaddleOCR engine.

    Configuration is optimized for:
    - English documents
    - rotated documents
    - text-line orientation
    - OCRv6 medium detection and recognition

    Document unwarping is intentionally disabled because
    our validation showed that orientation handling is
    sufficient for the current OCR requirements.
    """

    return PaddleOCR(
        lang="en",
        use_doc_orientation_classify=True,
        use_doc_unwarping=False,
        use_textline_orientation=True,
    )
