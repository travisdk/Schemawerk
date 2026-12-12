namespace Shop.Application.Abstractions;

public interface IClock
{
    DateTime Now { get; }
}
