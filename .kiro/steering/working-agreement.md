---
inclusion: always
---

# How to work on this project

- **Lean specs.** Hackathon scope: about 10 requirements per spec at most, plain acceptance
  criteria, small testable tasks. No hardware benchmarks, millimetre tolerances or approval
  gates beyond "the owner reviews at the end of each task".
- **Ask before** deleting files, removing tests, adding a dependency or paid service, changing
  the visual design, or changing anything listed under "Not decided yet" in `product.md`.
- **Use mock mode** while developing. Make a real (paid or limited) API call only when the owner
  asks for it, and say beforehand what it will cost (images or Tripo credits).
- **Keep the app working** after every task: `npm test` and `npm run build` pass.
- **Log progress** in `DEVLOG.md`: date, task, what was built, how Kiro helped. The hackathon
  submission needs this.
- **Be honest** in summaries: say what works, what is mocked, and what is not done.
