import numpy as np
import pypdfium2 as pdfium


def pdf_to_images(pdf_path: str, scale: float = 2.0) -> list[np.ndarray]:
    """
    Render every page of a PDF into NumPy RGB images.

    Args:
        pdf_path: Path to the PDF file.
        scale: Rendering scale. Higher values improve OCR quality
               but require more memory and processing time.

    Returns:
        A list of NumPy image arrays, one per PDF page.
    """

    pdf = pdfium.PdfDocument(pdf_path)

    images = []

    try:
        for page_index in range(len(pdf)):
            page = pdf[page_index]

            try:
                bitmap = page.render(scale=scale)
                pil_image = bitmap.to_pil().convert("RGB")
                image = np.array(pil_image)

                images.append(image)

            finally:
                page.close()

    finally:
        pdf.close()

    return images
