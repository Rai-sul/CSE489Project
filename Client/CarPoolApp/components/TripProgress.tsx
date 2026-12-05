import PoolWaitingScreen from './PoolWaitingScreen';

type TripProgressProps = {
  onCancelPool?: () => void;
};

export default function TripProgress({ onCancelPool }: TripProgressProps) {
  return <PoolWaitingScreen onCancel={onCancelPool ?? (() => undefined)} />;
}
