namespace Shop.Infrastructure;

public class SystemClock : IClock
{
    public DateTime Now => DateTime.UtcNow;
}
