.PHONY: check build test
check:
	npm run typecheck
	npm test
	npm run build

build:
	npm run build

test:
	npm test
