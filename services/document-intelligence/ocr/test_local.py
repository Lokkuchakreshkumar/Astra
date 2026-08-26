import json

from ocr.service import OCRService


service = OCRService()

result = service.extract(
    "tests/fixtures/inspection_test.pdf"
)

print(
    json.dumps(
        result,
        indent=2,
        ensure_ascii=False,
    )
)
