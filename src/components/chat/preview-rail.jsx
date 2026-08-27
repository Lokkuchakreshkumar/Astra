"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import * as React from "react";
import { LAYOUT } from "@/lib/springs";
import { cn } from "@/lib/cn";

const EASE_OUT = "easeOut";

// --- the three beui gesture hooks, inlined (they are only used here) --------

// A finger cannot hover: only mouse pointers may light a tick on hover.
function useHoverGesture() {
  return React.useMemo(
    () => ({
      enter: (event) => event.pointerType === "mouse",
      leave: (event) => event.pointerType === "mouse",
    }),
    []
  );
}

// Records the pointerdown before a click so the click can tell a tap from a
// mouse activation (keyboard activation leaves no record at all).
function useTapGesture() {
  const ref = React.useRef(null);
  return React.useMemo(
    () => ({
      start: (event, state) => {
        ref.current = { pointerType: event.pointerType, state };
      },
      take: () => {
        const gesture = ref.current;
        ref.current = null;
        return gesture;
      },
      drop: () => {
        ref.current = null;
      },
    }),
    []
  );
}

// The next tap outside the ref stands in for the pointer leaving it.
function useDismiss(active, onDismiss, ref) {
  React.useEffect(() => {
    if (!active) return;
    const onPointerDown = (event) => {
      if (!ref.current?.contains(event.target)) onDismiss();
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") onDismiss();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [active, onDismiss, ref]);
}

function DefaultPreview({ item }) {
  return (
    <div
      data-slot="preview-rail-card"
      className="rounded-2xl border border-border bg-card p-4 shadow-sm"
    >
      <p data-slot="preview-rail-title" className="font-medium text-card-foreground">
        {item.label}
      </p>
      {item.description ? (
        <div
          data-slot="preview-rail-description"
          className="mt-1 text-sm leading-6 text-muted-foreground"
        >
          {item.description}
        </div>
      ) : null}
    </div>
  );
}

export function PreviewRail({
  items,
  label = "Section navigation",
  orientation = "vertical",
  activeId,
  defaultActiveId,
  onActiveChange,
  onItemSelect,
  renderPreview,
  showPreview = true,
  previewSide = "after",
  highlightActive = false,
  itemSize = 24,
  children,
  className,
  railClassName,
  previewContainerClassName,
  previewClassName,
}) {
  const uid = React.useId();
  const reduce = useReducedMotion();
  const rootRef = React.useRef(null);
  const [internalActiveId, setInternalActiveId] = React.useState(
    defaultActiveId ?? items[0]?.id ?? ""
  );
  const [hoveredId, setHoveredId] = React.useState(null);
  // A finger cannot hover, so a tap lights the tick instead. Kept apart from
  // the hovered one: they end in different ways, and a stray mouse move must
  // not clear a tick the keyboard or a tap chose.
  const [pinnedId, setPinnedId] = React.useState(null);
  const [focusedId, setFocusedId] = React.useState(null);
  const tap = useTapGesture();
  const hover = useHoverGesture();

  const clearPinned = React.useCallback(() => setPinnedId(null), []);
  useDismiss(pinnedId !== null, clearPinned, rootRef);

  const requestedActiveId = activeId ?? internalActiveId;
  const selectedId = items.some((item) => item.id === requestedActiveId)
    ? requestedActiveId
    : (items[0]?.id ?? "");
  const displayedId = hoveredId ?? pinnedId ?? focusedId ?? "";
  const highlightedId = displayedId || (highlightActive ? selectedId : "");
  const displayedIndex = items.findIndex((item) => item.id === highlightedId);
  const rowTemplate = items.length ? `repeat(${items.length}, ${itemSize}px)` : undefined;
  const isHorizontal = orientation === "horizontal";

  const selectItem = (id) => {
    if (activeId === undefined) setInternalActiveId(id);
    onActiveChange?.(id);
  };

  return (
    <motion.div
      layoutRoot
      ref={rootRef}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setFocusedId(null);
          setPinnedId(null);
        }
      }}
      className={cn(
        "isolate relative flex w-full overflow-visible",
        isHorizontal ? "min-h-64 flex-col items-center justify-center" : "min-h-80",
        className
      )}
    >
      <nav
        aria-label={label}
        onPointerLeave={(event) => {
          if (hover.leave(event)) setHoveredId(null);
        }}
        style={isHorizontal ? { gridTemplateColumns: rowTemplate } : { gridTemplateRows: rowTemplate }}
        className={cn(
          "relative z-10 grid shrink-0",
          isHorizontal ? "h-12 w-fit max-w-full self-center justify-center" : "w-12 content-center",
          railClassName
        )}
      >
        {items.map((item, index) => {
          const selected = item.id === selectedId;
          const highlighted = item.id === highlightedId;
          const distance =
            displayedIndex < 0 ? Number.POSITIVE_INFINITY : Math.abs(index - displayedIndex);
          const scale = highlighted ? 1 : distance === 1 ? 0.68 : distance === 2 ? 0.44 : 0.25;

          const itemContent = (
            <motion.span
              data-slot="preview-rail-tick"
              aria-hidden="true"
              animate={isHorizontal ? { scaleY: scale } : { scaleX: scale }}
              transition={reduce ? { duration: 0 } : LAYOUT}
              className={cn(
                "block rounded-full bg-current",
                isHorizontal ? "h-12 w-[2.5px] origin-bottom" : "h-[2.5px] w-12 origin-left",
                highlighted ? "text-foreground" : undefined
              )}
            />
          );

          const sharedClassName = cn(
            "relative flex text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
            isHorizontal ? "h-12 w-6 items-end justify-center" : "h-6 w-12 items-center"
          );
          const sharedStyle = isHorizontal ? { width: itemSize } : { height: itemSize };
          const handlePointerEnter = (event) => {
            if (hover.enter(event)) setHoveredId(item.id);
          };
          const handlePointerDown = (event) => {
            tap.start(event, pinnedId === item.id);
            setFocusedId(null);
          };
          const dropGesture = () => tap.drop();
          const handleFocus = (currentTarget) => {
            if (currentTarget.matches(":focus-visible")) {
              setFocusedId(item.id);
            }
          };
          const handleSelect = (event) => {
            const gesture = tap.take();
            const tapped = gesture !== null && gesture.pointerType !== "mouse";

            if (tapped) {
              if (item.href && !gesture.state) {
                event.preventDefault();
                setPinnedId(item.id);
                return;
              }
              setPinnedId(item.id);
            }

            selectItem(item.id);
            onItemSelect?.(item);
          };

          return item.href ? (
            <a
              key={item.id}
              data-slot="preview-rail-item"
              href={item.href}
              target={item.target}
              rel={item.rel ?? (item.target === "_blank" ? "noreferrer noopener" : undefined)}
              aria-label={item.ariaLabel ?? item.label}
              aria-current={selected ? "page" : undefined}
              onPointerEnter={handlePointerEnter}
              onPointerDown={handlePointerDown}
              onPointerCancel={dropGesture}
              onKeyDown={dropGesture}
              onFocus={(event) => handleFocus(event.currentTarget)}
              onClick={handleSelect}
              style={sharedStyle}
              className={sharedClassName}
            >
              {itemContent}
            </a>
          ) : (
            <button
              key={item.id}
              data-slot="preview-rail-item"
              type="button"
              aria-label={item.ariaLabel ?? item.label}
              aria-current={selected ? "location" : undefined}
              onPointerEnter={handlePointerEnter}
              onPointerDown={handlePointerDown}
              onPointerCancel={dropGesture}
              onKeyDown={dropGesture}
              onFocus={(event) => handleFocus(event.currentTarget)}
              onClick={handleSelect}
              style={sharedStyle}
              className={sharedClassName}
            >
              {itemContent}
            </button>
          );
        })}
      </nav>

      {showPreview ? (
        <div
          aria-hidden="true"
          style={isHorizontal ? { gridTemplateColumns: rowTemplate } : { gridTemplateRows: rowTemplate }}
          className={cn(
            "pointer-events-none absolute z-50 grid",
            isHorizontal
              ? "top-1/2 left-1/2 h-5 w-fit max-w-full -translate-x-1/2 -translate-y-1/2 justify-center"
              : previewSide === "before"
                ? "inset-y-0 right-16 left-4 content-center"
                : "inset-y-0 right-4 left-16 content-center",
            previewContainerClassName
          )}
        >
          {items.map((item) => (
            <div
              key={item.id}
              style={isHorizontal ? { width: itemSize } : { height: itemSize }}
              className={cn("relative flex items-center", isHorizontal ? "justify-center" : undefined)}
            >
              {item.id === displayedId ? (
                <div
                  className={cn(
                    isHorizontal
                      ? "absolute bottom-12 left-1/2 w-72 -translate-x-1/2"
                      : cn("w-full max-w-sm", previewSide === "before" && "ml-auto"),
                    previewClassName
                  )}
                >
                  <motion.div layoutId={`preview-rail-card-${uid}`} transition={reduce ? { duration: 0 } : LAYOUT}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={item.id}
                        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4, filter: "blur(6px)" }}
                        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, filter: "blur(0px)" }}
                        exit={
                          reduce
                            ? { opacity: 0 }
                            : { opacity: 0, y: -2, filter: "blur(4px)", transition: { duration: 0.12, ease: EASE_OUT } }
                        }
                        transition={{ duration: reduce ? 0 : 0.18, ease: EASE_OUT }}
                      >
                        {renderPreview ? renderPreview(item) : <DefaultPreview item={item} />}
                      </motion.div>
                    </AnimatePresence>
                  </motion.div>
                </div>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {children ? <div className="min-h-0 min-w-0 flex-1">{children}</div> : null}
    </motion.div>
  );
}
