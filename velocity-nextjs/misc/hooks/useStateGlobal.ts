import {
	useState,
	useEffect,
	useRef,
	useCallback
} from "react";

// eslint-disable-next-line no-unused-vars
type SetGlobalValue<T> = (data: T, cb?: (state: T) => void) => void;

/**
 * useStateGlobal
 * * you can use this hook in addition of classic useState to get full capability of states
 * * this method return the current value state, set state method, reference to value and reference to previous value
 * * helpful when you have large logic to implement with state and ref and also it works inside global event listeners
 * @param initialValue : T
 * @returns [value, setValue, valueRef, prevValueRef] : Array<T, SetGlobalValue<T>, React.RefObject<T>, React.RefObject<T | undefined>>
 */
export const useStateGlobal = <T>(initialValue: T): [T, SetGlobalValue<T>, React.RefObject<T>, React.RefObject<T | undefined>] => {
	const [value, setValue] = useState<T>(initialValue);
	const valueRef = useRef<T>(value);
	const prevValueRef = useRef<T>();
	const cbRef = useRef<((_state: T) => void) | undefined>(undefined);

	useEffect(() => {
		valueRef.current = value;

		// Execute callback after value updates
		if (cbRef.current) {
			cbRef.current(value);
			cbRef.current = undefined; // Reset callback after execution
		}
	}, [value]);

	const setGlobalValue: SetGlobalValue<T> = useCallback((data, cb) => {
		prevValueRef.current = valueRef.current;
		valueRef.current = data;
		cbRef.current = cb; // Store callback
		setValue(data);
	}, []);

	return [value, setGlobalValue, valueRef, prevValueRef];
};
